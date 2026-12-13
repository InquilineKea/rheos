"use strict";

// The source is a 16 x 12 atlas of consecutive movie frames, not a segmentation.
function createStack(canvas, atlas, side, count) {
    function renderer() {
        const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false });
        if (!gl) return null;
        const program = gl.createProgram();
        function compile(kind, text) {
            const shader = gl.createShader(kind);
            gl.shaderSource(shader, text);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
            gl.attachShader(program, shader);
            gl.deleteShader(shader);
        }
        compile(gl.VERTEX_SHADER, `#version 300 es
            void main() {
                gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.);
            }`);
        compile(gl.FRAGMENT_SHADER, `#version 300 es
            precision highp float;
            precision highp sampler3D;
            uniform sampler3D stack, displacements;
            uniform float zPad;
            uniform bool warped;
            uniform mat3 axes;
            uniform vec2 resolution, channels, offset;
            uniform float scale, front, threshold, samples;
            uniform vec3 extent;
            out vec4 color;
            void main() {
                vec2 uv = (gl_FragCoord.xy - offset - 0.5 * resolution) / scale;
                vec3 origin = 0.5 * extent + axes * vec3(uv.x, -uv.y, 0.);
                vec3 ray = axes[2];
                vec3 inv = 1. / (ray + vec3(0.000001));
                vec3 a = (vec3(0.,0.,max(0.,front-zPad) * extent.z) - origin) * inv;
                vec3 b = (extent - origin) * inv;
                vec3 lo = min(a,b), hi = max(a,b);
                float first = max(max(lo.x,lo.y),lo.z);
                float last = min(min(hi.x,hi.y),hi.z);
                if (first >= last) discard;
                float stepSize = max(0.003, (last - first) / samples);
                vec3 coord = (origin + ray * (first + stepSize * 0.5)) / extent;
                vec3 delta = ray * stepSize / extent;
                vec3 nodeSpacing = 1. / vec3(textureSize(displacements,0));
                vec4 result = vec4(0.);
                for(int i = 0; i < 224; i++) {
                    if(float(i) * stepSize >= last - first || result.a > .986) break;
                    vec3 material = coord;
                    if (warped) {
                        // Invert q = X + u(X) in normalized stretched coordinates.
                        for (int j=0; j<6; j++) {
                            vec3 node = material*(1.-nodeSpacing) + .5*nodeSpacing;
                            material = coord - textureLod(displacements,node,0.).xyz;
                        }
                        if (material.z < front) { coord += delta; continue; }
                    }
                    vec2 signal = texture(stack, material).rg * channels;
                    vec2 v = smoothstep(vec2(threshold,threshold*.73), vec2(.96,.86), signal);
                    vec2 mass = v*v * vec2(0.74,1.28);
                    float density = mass.x + mass.y;
                    float alpha = min(.95, density * stepSize * 110.);
                    vec3 tint = mix(vec3(.12,.9,.92), vec3(1.,.36,.22), mass.y / max(.0001, density));
                    tint = mix(tint, vec3(1.), max(v.x,v.y) * .32);
                    float light = (.47 + .65 * max(v.x,v.y)) * (1. - .45 * stepSize * float(i));
                    result += (1. - result.a) * alpha * vec4(tint * light, 1.);
                    coord += delta;
                }
                color = result;
            }`);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        const uniforms = new Map();
        const loc = name => {
            if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name));
            return uniforms.get(name);
        };
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_3D, tex);
        gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RG8, side, side, count);
        for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) {
            gl.texParameteri(gl.TEXTURE_3D, key, gl.CLAMP_TO_EDGE);
        }
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        const tile = document.createElement("canvas");
        tile.width = tile.height = side;
        const ctx = tile.getContext("2d", { willReadFrequently: true });
        const pixels = new Uint8Array(2 * side * side);
        for (let i = 0; i < count; i++) {
            drawSection(ctx, i);
            const rgba = ctx.getImageData(0, 0, side, side).data;
            for (let j = 0, k = 0; j < rgba.length; j += 4) {
                pixels[k++] = (rgba[j + 1] + rgba[j + 2]) / 2;
                pixels[k++] = rgba[j];
            }
            gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, i, side, side, 1, gl.RG, gl.UNSIGNED_BYTE, pixels);
        }
        const deformation = gl.createTexture();
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_3D,deformation);
        gl.uniform1i(loc("displacements"),1);
        for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R]) {
            gl.texParameteri(gl.TEXTURE_3D,key,gl.CLAMP_TO_EDGE);
        }
        gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        const nodes = MechanicsData.shape.map(n=>n+1);
        gl.texStorage3D(gl.TEXTURE_3D,1,gl.RGBA16F,...nodes);
        let uploaded;
        if (gl.getError() !== gl.NO_ERROR) throw Error("Cannot initialize 3D texture");
        return ({ axes, scale, extent, fast, w, h, threshold = .4, front = 0, channel = "both",
            viewport = [0,0,w,h], clear = true, solution = null }) => {
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
            gl.viewport(...viewport);
            if (clear) gl.clear(gl.COLOR_BUFFER_BIT);
            if (solution && solution.grid!==uploaded) {
                gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,0,...nodes,gl.RGBA,gl.FLOAT,solution.grid);
                uploaded = solution.grid;
            }
            gl.uniform1i(loc("warped"),solution?1:0);
            gl.uniform1f(loc("zPad"),solution?.maxZ ?? 0);
            gl.uniformMatrix3fv(loc("axes"), false, axes);
            gl.uniform3fv(loc("extent"), extent);
            gl.uniform2f(loc("offset"), viewport[0], viewport[1]);
            gl.uniform2f(loc("resolution"), viewport[2], viewport[3]);
            gl.uniform1f(loc("scale"), scale);
            gl.uniform1f(loc("samples"), fast ? 70 : 210);
            gl.uniform1f(loc("threshold"), threshold);
            gl.uniform1f(loc("front"), front);
            gl.uniform2f(loc("channels"), channel !== "tpaf" ? 1 : 0, channel !== "shg" ? 1 : 0);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        };
    }

    function drawSection(ctx, index) {
        ctx.drawImage(atlas, index % 16 * side, Math.floor(index / 16) * side, side, side, 0, 0, side, side);
    }
    return { renderer, drawSection };
}

function createDermalVolume(download) {
    const el = id => document.getElementById(id);
    const canvas = el("stackCanvas"), atlas = el("stackAtlas"), plane = el("stackPlane");
    const stage = el("stackStage"), outline = el("stackOutline"), status = el("stackStatus");
    const zoom = el("stackZoom"), depth = el("stackDepth"), cutoff = el("stackCutoff");
    const channel = el("stackChannel"), slice = el("stackSlice"), orbit = el("stackOrbit");
    const pull = el("skinPull"), reference = el("pullReference"), playPull = el("skinPullPlay");
    const directions = el("pullAxis").querySelectorAll("button");
    const side = plane.width, count = Number(depth.max), thickness = (count - 1) * 2 / 633;
    const { renderer, drawSection } = createStack(canvas, atlas, side, count);
    const preview = plane.getContext("2d", { willReadFrequently: true });
    const compare = el("stackCompare"), modelLabel = el("stackModelLabel");
    const image = el("largePlane"), scan = el("largeReference");
    const inspector = createTextureView(atlas,plane,index=>{
        depth.value = index+1;
        depth.oninput();
    });
    const mechanics = createMechanicsView(inspector,download,()=>{ stop(); render(); });
    const baseline = el("mechBase"), overlay = el("mechOverlay");
    let paired = false, sliceKey, heterogeneous = false, snapshot = null;
    let axis = "x", original = false, previewIndex = -1, texture;
    let active = false, ready = false, paint, section = false, drag, playback, frame, settle;
    let yaw = 0.59, tilt = 0.85;

    function updateStretch() {
        const index = depth.valueAsNumber - 1;
        if (index !== previewIndex) {
            drawSection(preview, index);
            texture = Collagen.sectionDirections(preview.getImageData(0, 0, side, side).data, side);
            previewIndex = index;
        }
        const amount = pull.valueAsNumber;
        const factors = Collagen.skinStretch(amount / 100, axis);
        const initial = Collagen.alignedFraction(texture[axis]);
        const predicted = Collagen.alignedFraction(texture[axis], 1 + amount / 100, factors[2]);
        for (const [key, value] of [["base", initial], ["model", predicted]]) {
            const text = Number.isFinite(value) ? `${(100 * value).toFixed(1)}%` : "";
            el(key + "Share").textContent = text || "n/a";
            el(key + "Bar").style.width = text || "0%";
        }
        el("pullNumber").textContent = `${amount.toFixed(1)}%`;
        reference.disabled = !amount;
        reference.setAttribute("aria-pressed", original);
        reference.textContent = original ? "View model" : "View original";
        const load = `${axis.toUpperCase()} +${amount.toFixed(1)}%`;
        const model = `${snapshot?"Fatigue":heterogeneous?"Image-based":"Uniform"} \u00b7 ${load}`;
        compare.textContent = paired ? "Single view" : amount ? "Compare" : "Compare +15%";
        compare.setAttribute("aria-pressed",paired);
        modelLabel.hidden = !paired;
        modelLabel.textContent = model;
        el("mechCompareLabel").hidden = !(heterogeneous && paired);
        el("mechOverlayLabel").hidden = !heterogeneous || original;
        el("skinState").textContent = paired && heterogeneous && baseline.value==="uniform" ?
            `Uniform \u00b7 ${load}` : amount && !original && !paired ? model : "Original scan";
        return original ? [1, 1, 1] : factors;
    }

    function sectionImage(solution,z) {
        const key = `${previewIndex}:${channel.value}:${solution?solution.axis+solution.percent+":"+solution.ratio:"flat"}`;
        if (sliceKey===key) return;
        sliceKey = key;
        const pixels = preview.getImageData(0,0,side,side);
        if (channel.value!=="both") {
            const data = pixels.data;
            for (let i=0; i<data.length; i+=4) {
                if (channel.value==="shg") {
                    data[i] = 0;
                    data[i+1] = data[i+2] = (data[i+1]+data[i+2])/2;
                } else data[i+1] = data[i+2] = 0;
            }
        }
        scan.getContext("2d").putImageData(pixels,0,0);
        const deformed = solution ? new ImageData(DermalMechanics.project(solution,pixels,z),side,side) : pixels;
        image.getContext("2d").putImageData(deformed,0,0);
    }

    function render(fast = false) {
        if (!active || !ready || !stage.clientWidth) return;
        const [sx, sy, sz] = updateStretch();
        const patch = inspector.update(previewIndex,axis,pull.valueAsNumber/100);
        const field = heterogeneous ? mechanics.update(axis,pull.valueAsNumber,previewIndex,snapshot) : null;
        const solution = !original && pull.valueAsNumber ? field : null;
        const stacked = paired && stage.clientWidth<620;
        stage.classList.toggle("stacked",stacked);
        stage.classList.toggle("comparing",paired);
        const width = stage.clientWidth, height = stage.clientHeight;
        const w = paired && !stacked ? width/2 : width, h = stacked ? height/2 : height;
        const scale = Math.min(w / (paired?1.75:1.66), h / 1.83) * zoom.valueAsNumber / 100;
        const c = Math.cos(yaw), s = Math.sin(yaw), t = Math.sin(tilt), u = Math.cos(tilt);
        const axes = [c, -s, 0, s * u, c * u, t, -s * t, -c * t, u];
        const clipped = (depth.valueAsNumber - 1) / count;
        el("stackNumber").textContent = `${depth.value} / ${count}`;
        el("stackPrev").disabled = depth.valueAsNumber === 1;
        el("stackNext").disabled = depth.valueAsNumber === count;
        for (const control of [depth, cutoff, zoom, pull]) {
            control.style.setProperty("--portion", `${100 * (control.valueAsNumber - control.min) / (control.max - control.min)}%`);
        }
        el("volume").querySelector('[for="stackCutoff"] output').textContent = `${cutoff.value}%`;
        el("volume").querySelector('[for="stackZoom"] output').textContent = `${zoom.value}%`;
        scan.hidden = !(section && paired);
        if (section) sectionImage(solution,clipped);
        el("stackMode").textContent = section ? `Section ${depth.value}` : `3D \u00b7 ${count - depth.valueAsNumber + 1} sections`;
        const extent = [sx, sy, thickness * sz];
        const ratio = Math.min(devicePixelRatio, (fast ? 510 : 1150) / width);
        // Project the same extents used in the shader, including the cut plane.
        function ring(z, [a, b, d], [x0,y0,x1,y1]=[0,0,1,1]) {
            return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([x,y])=>[x-.5,y-.5]).map(([x, y]) =>
                `${w / 2 + scale * (c * x * a - s * y * b)},${h / 2 + scale * (u * (s * x * a + c * y * b) + t * (z - .5) * d)}`);
        }
        function box(dimensions) {
            const top = ring(0, dimensions), bottom = ring(1, dimensions);
            return `M${top.join("L")}Z M${bottom.join("L")}Z ${top.map((p, i) => `M${p}L${bottom[i]}`).join(" ")}`;
        }
        function pane(dims,x,y,target,first,local=null) {
            const outer = `<svg x="${x}" y="${y}" style="width:${w}px;height:${h}px;stroke:inherit;stroke-width:inherit" overflow="hidden">`;
            if (section) {
                const size = Math.min(w,h-92)*zoom.valueAsNumber/132;
                const a = size*dims[0], b = size*dims[1];
                Object.assign(target.style,{width:`${a}px`,height:`${b}px`,left:`${x+(w-a)/2}px`,top:`${y+(h-b)/2}px`});
                const ghost = dims[2]===thickness ? "" : `<rect class="scan-box" x="${(w-size)/2}" y="${(h-size)/2}" width="${size}" height="${size}"/>`;
                const mark = local ? mechanics.overlay(clipped,([u,v])=>[w/2+(u-.5)*a,h/2+(v-.5)*b]) :
                    patch ? `<rect class="stack-patch" x="${(w-a)/2+patch[0]*a}" y="${(h-b)/2+patch[1]*b}"
                    width="${(patch[2]-patch[0])*a}" height="${(patch[3]-patch[1])*b}"/>` : "";
                const inset = [Math.max(0,(b-h)/2), Math.max(0,(a-w)/2)];
                target.style.clipPath = `inset(${inset[0]}px ${inset[1]}px)`;
                return outer+ghost+mark+"</svg>";
            }
            const viewport = [x,height-y-h,w,h].map(v=>Math.round(v*ratio));
            paint({axes,extent:dims,fast,scale:scale*ratio,w:Math.round(width*ratio),h:Math.round(height*ratio),
                viewport,clear:first,threshold:cutoff.valueAsNumber/100,front:clipped,channel:channel.value,solution:local});
            const ghost = dims[2]===thickness ? "" : `<path class="scan-box" d="${box([1,1,thickness])}"/>`;
            const mark = local ? mechanics.overlay(clipped,([u0,v0,z0])=>{
                const a=(u0-.5)*dims[0], b=(v0-.5)*dims[1];
                return [w/2+scale*(c*a-s*b),h/2+scale*(u*(s*a+c*b)+t*(z0-.5)*dims[2])];
            }) : patch ? `<path class="stack-patch" d="M${ring(clipped,dims,patch).join("L")}Z"/>` : "";
            return `${outer}${ghost}<path d="${box(dims)}"/><path class="cut-ring" d="M${ring(clipped,dims).join("L")}Z"/>${mark}</svg>`;
        }
        outline.setAttribute("viewBox",`0 0 ${width} ${height}`);
        const ref = heterogeneous && baseline.value==="uniform" ? extent : [1,1,thickness];
        const before = paired ? pane(ref,0,0,scan,true) : "";
        outline.innerHTML = before+pane(extent,width-w,height-h,image,!paired,solution);
    }

    function interact() {
        render(true);
        clearTimeout(settle);
        settle = setTimeout(() => render(), 160);
    }

    function setSection(on) {
        section = on || !paint;
        canvas.hidden = section;
        el("largePlane").hidden = !section;
        orbit.disabled = cutoff.disabled = section;
        slice.setAttribute("aria-pressed", section);
        slice.disabled = !paint;
        slice.querySelector("svg").toggleAttribute("hidden", !paint);
        slice.querySelector("use").setAttribute("href", section ? "#shrink" : "#expand");
        slice.setAttribute("aria-label", !paint ? "Original optical section" : section ? "Return to volume" : "Switch to optical section");
        el("stackSliceHint").textContent = !paint ? "Original colors" : section ? "Select to return to 3D" : "Original colors \u00b7 Select for 2D";
        for (const [i, name] of ["tpaf", "shg"].entries()) {
            stage.querySelectorAll(".stack-key span")[i].hidden = channel.value === name;
        }
        render();
    }

    function stop() {
        playback = null;
        cancelAnimationFrame(frame);
        clearTimeout(settle);
        orbit.setAttribute("aria-pressed", "false");
        el("stackScan").innerHTML = '<svg><use href="#play"/></svg>Scan depth';
        playPull.innerHTML = '<svg><use href="#play"/></svg>Play stretch';
    }

    function animate(kind) {
        const wasPlaying = playback === kind;
        stop();
        if (wasPlaying) return render();
        playback = kind;
        if (kind === "orbit") orbit.setAttribute("aria-pressed", "true");
        else if (kind === "stretch") {
            original = false;
            if (pull.valueAsNumber === Number(pull.max)) pull.value = 0;
            playPull.innerHTML = '<svg><use href="#pause"/></svg>Pause stretch';
        } else {
            if (depth.valueAsNumber === count) depth.value = 1;
            el("stackScan").innerHTML = '<svg><use href="#pause"/></svg>Pause scan';
        }
        let last = performance.now(), cursor = kind === "stretch" ? pull.valueAsNumber : depth.valueAsNumber;
        function tick(time) {
            const dt = Math.max(0, Math.min(time - last, 100)) / 1000;
            last = time;
            if (kind === "orbit") yaw += dt * 0.38;
            else {
                const control = kind === "stretch" ? pull : depth;
                const previous = control.value;
                cursor += dt * (kind === "stretch" ? 4 : 13);
                control.value = cursor;
                if (control.value === control.max) {
                    stop();
                    render();
                    return;
                }
                if (previous===control.value) {
                    frame = requestAnimationFrame(tick);
                    return;
                }
            }
            render(true);
            frame = requestAnimationFrame(tick);
        }
        frame = requestAnimationFrame(tick);
    }

    function mode(useImage) {
        heterogeneous = useImage;
        pull.step = useImage ? "1" : "0.1";
        if (useImage) pull.value = Math.round(pull.valueAsNumber);
        mechanics.setActive(useImage);
        for (const b of el("mechMode").children) {
            b.setAttribute("aria-pressed",(b.value==="image")===useImage);
        }
    }
    for (const b of el("mechMode").children) b.onclick = ()=>{
        stop();
        mode(b.value==="image");
        original = false;
        if (heterogeneous && !pull.valueAsNumber) {
            pull.value = 15;
            paired = true;
        }
        render();
    };
    baseline.onchange = overlay.onchange = ()=>render();

    function pin(state) {
        snapshot = state;
        sliceKey = null;
        el("ftPinned").hidden = !state;
        el("ftPinnedText").textContent = state ? `Fatigue snapshot: ${state.title}` : "";
        for (const control of [pull,playPull,...directions,...el("mechMode").children,el("mechWeight")]) {
            control.disabled = !!state;
        }
    }
    el("ftRelease").onclick = ()=>{ pin(null); render(); };

    function reset() {
        stop();
        pin(null);
        mode(false);
        el("mechWeight").value = "0.25";
        baseline.value = "uniform";
        overlay.checked = true;
        yaw = 0.59;
        tilt = 0.85;
        for (const control of [depth, cutoff, zoom, pull]) control.value = control.defaultValue;
        original = false;
        paired = false;
        inspector.reset();
        selectAxis("x");
        channel.value = "both";
        setSection(false);
    }
    function move(dx, dy) {
        yaw += dx;
        tilt = Math.max(-1.56, Math.min(1.56, tilt + dy));
        interact();
    }
    canvas.onpointerdown = event => {
        if (section || !ready) return;
        stop();
        canvas.setPointerCapture(event.pointerId);
        drag = [event.clientX, event.clientY];
    };
    canvas.onpointermove = event => {
        if (!drag || !canvas.hasPointerCapture(event.pointerId)) return;
        move((event.clientX - drag[0]) * .01, (event.clientY - drag[1]) * .01);
        drag = [event.clientX, event.clientY];
    };
    canvas.onlostpointercapture = () => { drag = null; render(); };
    canvas.onkeydown = event => {
        const arrows = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] };
        if (Object.hasOwn(arrows, event.key)) move(...arrows[event.key]);
        else if (["+", "=", "-"].includes(event.key)) {
            zoom.value = zoom.valueAsNumber + (event.key === "-" ? -10 : 10);
            interact();
        } else if (event.key === "Home") reset();
        else return;
        event.preventDefault();
    };
    stage.addEventListener("wheel", event => {
        if (event.ctrlKey) return;
        event.preventDefault();
        zoom.value = zoom.valueAsNumber - Math.sign(event.deltaY) * 10;
        interact();
    }, { passive: false });
    zoom.oninput = cutoff.oninput = interact;
    function selectAxis(value) {
        axis = value;
        for (const button of directions) button.setAttribute("aria-pressed", axis === button.dataset.axis);
    }
    for (const button of directions) button.onclick = () => {
        selectAxis(button.dataset.axis);
        original = false;
        render();
    };
    pull.oninput = () => { stop(); original = false; interact(); };
    reference.onclick = () => { stop(); paired = false; original = !original; render(); };
    compare.onclick = () => {
        stop();
        original = false;
        paired = !paired;
        if (paired && !pull.valueAsNumber) pull.value = 15;
        render();
    };
    playPull.onclick = () => animate("stretch");
    depth.oninput = () => { stop(); interact(); };
    el("stackPrev").onclick = () => { depth.stepDown(); depth.oninput(); };
    el("stackNext").onclick = () => { depth.stepUp(); depth.oninput(); };
    el("stackReset").onclick = reset;
    el("stackScan").onclick = () => animate("scan");
    orbit.onclick = () => animate("orbit");
    channel.onchange = () => setSection(section);
    slice.onclick = () => { stop(); setSection(!section); };
    scan.onclick = image.onclick = () => { if (paint) setSection(false); };
    const viewer = stage.parentElement;
    el("stackExpand").hidden = !document.fullscreenEnabled;
    el("stackExpand").onclick = () => document.fullscreenElement ? document.exitFullscreen() : viewer.requestFullscreen();
    document.addEventListener("fullscreenchange", () => {
        el("stackExpand").querySelector("use").setAttribute("href", document.fullscreenElement ? "#shrink" : "#expand");
        el("stackExpand").setAttribute("aria-label", document.fullscreenElement ? "Exit full screen" : "Expand viewer");
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
    new ResizeObserver(() => render()).observe(stage);
    const hint = el("volumeHint").textContent;
    function fallback() {
        stop();
        paint = null;
        el("volumeHint").textContent = "3D graphics are unavailable here. Scan the original optical sections or use the depth slider.";
        setSection(true);
    }
    canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); fallback(); });
    canvas.addEventListener("webglcontextrestored", load);
    async function load() {
        try {
            await atlas.decode();
            if (atlas.naturalWidth !== side * 16 || atlas.naturalHeight !== side * 12) throw Error("Unexpected atlas dimensions");
            ready = true;
            status.hidden = true;
            try { paint = renderer(); }
            catch (error) { console.warn(error); paint = null; }
            el("volumeHint").textContent = hint;
            if (!paint) fallback();
            reset();
            mode(true);
            paired = true;
            pull.value = 15;
            depth.value = 30;
        } catch (error) {
            if (ready) fallback();
            else status.textContent = "The microscopy atlas could not be decoded. Reopen the standalone build.";
            console.warn(error);
        }
    }
    return {
        async show(request) {
            active = true;
            if (!ready) await load();
            if (!ready || !active) return;
            if (request) {
                stop();
                pin(request.fatigue ?? null);
                mode(!!snapshot);
                paired = !!snapshot;
                depth.value = request.section;
                pull.value = request.strain * 100;
                selectAxis(request.axis);
                original = false;
                if (snapshot) {
                    el("mechWeight").value = snapshot.field.ratio;
                    overlay.checked = true;
                    baseline.value = "uniform";
                    inspector.select(request.tile,request.section-1);
                }
            } else if (snapshot) {
                pin(null);
            }
            render();
        },
        exportRows:inspector.exportRows,
        hide() { active = false; stop(); },
    };
}
