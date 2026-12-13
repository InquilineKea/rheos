"use strict";

// The source is a 16 x 12 atlas of consecutive movie frames, not a segmentation.
function createDermalVolume() {
    const el = id => document.getElementById(id);
    const canvas = el("stackCanvas"), atlas = el("stackAtlas"), plane = el("stackPlane");
    const stage = el("stackStage"), outline = el("stackOutline"), status = el("stackStatus");
    const zoom = el("stackZoom"), depth = el("stackDepth"), cutoff = el("stackCutoff");
    const channel = el("stackChannel"), slice = el("stackSlice"), orbit = el("stackOrbit");
    const side = plane.width, count = Number(depth.max), thickness = (count - 1) * 2 / 633;
    const preview = plane.getContext("2d");
    let active = false, ready = false, paint, section = false, drag, playback, frame, settle;
    let yaw = 0.59, tilt = 0.85;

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
            uniform sampler3D stack;
            uniform mat3 axes;
            uniform vec2 resolution, channels;
            uniform float scale, front, threshold, samples, height;
            out vec4 color;
            void main() {
                vec2 uv = (gl_FragCoord.xy - 0.5 * resolution) / scale;
                vec3 origin = vec3(0.5, 0.5, height * 0.5) + axes * vec3(uv.x, -uv.y, 0.);
                vec3 ray = axes[2];
                vec3 inv = 1. / (ray + vec3(0.000001));
                vec3 a = (vec3(0.,0.,front * height) - origin) * inv;
                vec3 b = (vec3(1.,1.,height) - origin) * inv;
                vec3 lo = min(a,b), hi = max(a,b);
                float first = max(max(lo.x,lo.y),lo.z);
                float last = min(min(hi.x,hi.y),hi.z);
                if (first >= last) discard;
                float stepSize = max(0.003, (last - first) / samples);
                vec3 coord = (origin + ray * (first + stepSize * 0.5)) / vec3(1.,1.,height);
                vec3 delta = ray * stepSize / vec3(1.,1.,height);
                vec4 result = vec4(0.);
                for(int i = 0; i < 224; i++) {
                    if(float(i) * stepSize >= last - first || result.a > .986) break;
                    vec2 signal = texture(stack, coord).rg * channels;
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
        if (gl.getError() !== gl.NO_ERROR) throw Error("Cannot initialize 3D texture");
        gl.uniform1f(loc("height"), thickness);
        return (axes, scale, fast) => {
            const ratio = Math.min(devicePixelRatio, (fast ? 510 : 1150) / stage.clientWidth);
            const w = Math.round(stage.clientWidth * ratio), h = Math.round(stage.clientHeight * ratio);
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
            gl.viewport(0, 0, w, h);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.uniformMatrix3fv(loc("axes"), false, axes);
            gl.uniform2f(loc("resolution"), w, h);
            gl.uniform1f(loc("scale"), scale * ratio);
            gl.uniform1f(loc("samples"), fast ? 70 : 210);
            gl.uniform1f(loc("threshold"), cutoff.valueAsNumber / 100);
            gl.uniform1f(loc("front"), (depth.valueAsNumber - 1) / count);
            gl.uniform2f(loc("channels"), channel.value !== "tpaf" ? 1 : 0, channel.value !== "shg" ? 1 : 0);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        };
    }

    function drawSection(ctx, index) {
        ctx.drawImage(atlas, index % 16 * side, Math.floor(index / 16) * side, side, side, 0, 0, side, side);
    }

    function render(fast = false) {
        if (!active || !ready || !stage.clientWidth) return;
        const w = stage.clientWidth, h = stage.clientHeight;
        const scale = Math.min(w / 1.52, h / 1.64) * zoom.valueAsNumber / 100;
        const c = Math.cos(yaw), s = Math.sin(yaw), t = Math.sin(tilt), u = Math.cos(tilt);
        const axes = [c, -s, 0, s * u, c * u, t, -s * t, -c * t, u];
        const clipped = (depth.valueAsNumber - 1) / count;
        el("stackNumber").textContent = `${depth.value} / ${count}`;
        el("stackPrev").disabled = depth.valueAsNumber === 1;
        el("stackNext").disabled = depth.valueAsNumber === count;
        for (const control of [depth, cutoff, zoom]) {
            control.style.setProperty("--portion", `${100 * (control.valueAsNumber - control.min) / (control.max - control.min)}%`);
        }
        el("volume").querySelector('[for="stackCutoff"] output').textContent = `${cutoff.value}%`;
        el("volume").querySelector('[for="stackZoom"] output').textContent = `${zoom.value}%`;
        drawSection(preview, depth.valueAsNumber - 1);
        if (section) {
            el("largePlane").getContext("2d").drawImage(plane, 0, 0);
            el("largePlane").style.width = `${Math.min(w, h - 92) * zoom.valueAsNumber / 100}px`;
            el("stackMode").textContent = `Section ${depth.value}`;
            return;
        }
        el("stackMode").textContent = `3D \u00b7 ${count - depth.valueAsNumber + 1} sections`;
        paint(axes, scale, fast);
        // Use the same projection for the wire frame and the movable cut plane.
        const ring = z => [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([x, y]) =>
            `${w / 2 + scale * (c * x - s * y)},${h / 2 + scale * (u * (s * x + c * y) + t * (z - .5) * thickness)}`);
        const top = ring(0), bottom = ring(1);
        outline.setAttribute("viewBox", `0 0 ${w} ${h}`);
        outline.innerHTML = `<path d="M${top.join("L")}Z M${bottom.join("L")}Z ${top.map((p, i) => `M${p}L${bottom[i]}`).join(" ")}"/>
            <path class="cut-ring" d="M${ring(clipped).join("L")}Z"/>`;
    }

    function interact() {
        render(true);
        clearTimeout(settle);
        settle = setTimeout(() => render(), 160);
    }

    function setSection(on) {
        section = on || !paint;
        canvas.hidden = outline.hidden = section;
        el("largePlane").hidden = !section;
        orbit.disabled = cutoff.disabled = channel.disabled = section;
        slice.setAttribute("aria-pressed", section);
        slice.disabled = !paint;
        slice.querySelector("svg").hidden = !paint;
        slice.querySelector("use").setAttribute("href", section ? "#shrink" : "#expand");
        slice.setAttribute("aria-label", section ? "Return to volume" : "Enlarge merged optical section");
        el("stackSliceHint").textContent = !paint ? "Original colors" : section ? "Select to return to 3D" : "Original colors \u00b7 Select to enlarge";
        for (const [i, name] of ["tpaf", "shg"].entries()) {
            stage.querySelectorAll(".stack-key span")[i].hidden = !section && channel.value === name;
        }
        render();
    }

    function stop() {
        playback = null;
        cancelAnimationFrame(frame);
        clearTimeout(settle);
        orbit.setAttribute("aria-pressed", "false");
        el("stackScan").innerHTML = '<svg><use href="#play"/></svg>Scan depth';
    }

    function animate(kind) {
        const wasPlaying = playback === kind;
        stop();
        if (wasPlaying) return render();
        playback = kind;
        if (kind === "orbit") orbit.setAttribute("aria-pressed", "true");
        else {
            if (depth.valueAsNumber === count) depth.value = 1;
            el("stackScan").innerHTML = '<svg><use href="#pause"/></svg>Pause scan';
        }
        let last = performance.now(), cursor = depth.valueAsNumber;
        function tick(time) {
            const dt = Math.max(0, Math.min(time - last, 100)) / 1000;
            last = time;
            if (kind === "orbit") yaw += dt * 0.38;
            else {
                cursor += dt * 13;
                depth.value = Math.round(cursor);
                if (depth.valueAsNumber === count) {
                    stop();
                    render();
                    return;
                }
            }
            render(true);
            frame = requestAnimationFrame(tick);
        }
        frame = requestAnimationFrame(tick);
    }

    function reset() {
        stop();
        yaw = 0.59;
        tilt = 0.85;
        for (const control of [depth, cutoff, zoom]) control.value = control.defaultValue;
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
    depth.oninput = () => { stop(); interact(); };
    el("stackPrev").onclick = () => { depth.stepDown(); depth.oninput(); };
    el("stackNext").onclick = () => { depth.stepUp(); depth.oninput(); };
    el("stackReset").onclick = reset;
    el("stackScan").onclick = () => animate("scan");
    orbit.onclick = () => animate("orbit");
    channel.onchange = () => setSection(false);
    slice.onclick = () => { stop(); setSection(!section); };
    el("largePlane").onclick = () => { if (paint) setSection(false); };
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
            paint = renderer();
            if (paint) {
                el("volumeHint").textContent = hint;
                reset();
            }
            else fallback();
        } catch (error) {
            if (ready) fallback();
            else status.textContent = "The microscopy atlas could not be decoded. Reopen the standalone build.";
            console.warn(error);
        }
    }
    return {
        show() { active = true; if (ready) render(); else load(); },
        hide() { active = false; stop(); },
    };
}
