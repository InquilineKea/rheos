"use strict";

function createTensorView() {
    const el = name => document.getElementById("tx" + name);
    const { mul, inverse, transpose, material, localFiber, compare } = TensorLab;
    const atlas = document.getElementById("stackAtlas");
    const texture = el("Texture"), amount = el("Amount"), quantity = el("Quantity");
    const gpu = document.createElement("canvas"), image = document.createElement("canvas");
    const stack = createStack(gpu, atlas, 224, 192);
    const labels = ["Intact", "No treatment", "Matrix repair"];
    const names = ["X", "Y", "Z", "XY", "XZ", "YZ"];
    const pct = v => `${(v * 100).toFixed(1)}%`;
    const fmt = v => (Math.abs(v) < .0005 ? 0 : v).toFixed(3);
    const fill = input => input.style.setProperty("--portion",
        `${100 * (input.valueAsNumber - +input.min) / (input.max - input.min)}%`);
    const mark = (group, key, value) => {
        for (const b of el(group).children) b.setAttribute("aria-pressed", b.dataset[key] === value);
    };
    let snapshot, materials, results, renderVolume, isVolume, extent, endpoint;
    let live = false, match = true, yaw, tilt, drag, cycle, settle, version = 0;
    const cards = labels.map((name, i) => {
        const card = document.createElement("article");
        card.className = "panel";
        card.innerHTML = `<div class="between"><h2>${name}</h2><span></span></div>
            <canvas tabindex="0" role="img" aria-label="${name} matrix. Drag or press arrow keys to rotate all views."></canvas>
            <div class="tx-values"></div>`;
        el("States").append(card);
        const table = document.createElement("article");
        table.className = "panel";
        el("Tables").append(table);
        const canvas = card.querySelector("canvas");
        return { table, canvas, ctx: canvas.getContext("2d"), label: card.querySelector("span"),
            stats: card.querySelector(".tx-values"), name, i };
    });
    const controls = names.map((name, i) => {
        const box = document.createElement("div");
        box.innerHTML = `<label class="between" for="tx${name}">${i < 3 ? "Axial" : "Shear"} ${name}
            <output for="tx${name}"></output></label>
            <input id="tx${name}" type="range" min="${i < 3 ? -35 : -60}" max="${i < 3 ? 45 : 60}" step=".1">`;
        el("Inputs").append(box);
        const slider = box.querySelector("input");
        slider.oninput = () => {
            endpoint[i] = slider.valueAsNumber / 100;
            mark("Presets", "preset", null);
            update(true);
        };
        return slider;
    });

    function preset(key) {
        const a = 1 / Math.sqrt(1.25) - 1;
        endpoint = {
            x: [.25,a,a,0,0,0], y: [a,.25,a,0,0,0], z: [a,a,.25,0,0,0],
            biaxial: [.2,.2,1 / 1.44 - 1,0,0,0], compression: [.1,.1,-.25,0,0,0],
            xy: [0,0,0,.4,0,0], xz: [0,0,0,0,.4,0], yz: [0,0,0,0,0,.4],
            mixed: [.2,-.1,.05,.25,-.2,.15],
        }[key];
        controls.forEach((input, i) => { input.value = endpoint[i] * 100; });
        mark("Presets", "preset", key);
        amount.value = 100;
    }

    function plane() {
        const key = texture.value;
        const ctx = image.getContext("2d", { willReadFrequently: true });
        if (key === "slice" || key === "stack") {
            image.width = image.height = 224;
            stack.drawSection(ctx, snapshot.slab.section - 1);
        } else {
            // Keep scale bars, captions and inset frames out of the warped crop.
            const crops = {
                sokol: ['[data-evidence="nano"] img', 0, 0, 1400, 768],
                huang: ['[data-evidence="nano"] img:nth-of-type(3)', 159, 7, 179, 171],
                li: ['[data-evidence="micro"] img', 110, 305, 600, 325],
            };
            const kind = key.slice(0, -1);
            let source, crop;
            if (key.startsWith("shg")) {
                source = document.querySelector(`#loadFrames img[data-strain="${key.slice(3)}"]`);
                crop = [6, 7, 354, 290];
            } else if (kind === "afm" || kind === "stain") {
                source = document.querySelectorAll(`#microPair img[data-method="${kind}"]`)[Number(key.at(-1))];
                crop = kind === "afm" ? [20, 178, 386, 170] : [6, 10, 400, 260];
            } else {
                const [selector, ...rect] = crops[key];
                source = document.querySelector(selector);
                crop = rect;
            }
            image.width = crop[2];
            image.height = crop[3];
            ctx.drawImage(source, ...crop, 0, 0, image.width, image.height);
        }
        // In-plane directions perpendicular to the image gradient. The plane
        // is never extruded into a fictitious stack.
        const w = image.width, h = image.height;
        const px = ctx.getImageData(0, 0, w, h).data;
        const bins = new Float64Array(90);
        const signal = i => key === "slice" || key === "stack" ? px[4*i+1] + px[4*i+2]
            : key.startsWith("shg") ? px[4*i] : px[4*i] + px[4*i+1] + px[4*i+2];
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
            const i = y * w + x;
            const dx = signal(i + 1) - signal(i - 1), dy = signal(i + w) - signal(i - w);
            const angle = Math.atan2(dx, -dy);
            bins[Math.floor((angle / Math.PI + 1) * 90) % 90] += dx*dx + dy*dy;
        }
        const sum = bins.reduce((a, b) => a + b);
        if (!sum) throw Error("No texture contrast");
        return Array.from(bins, (weight, i) => {
            const angle = (i + .5) * Math.PI / 90;
            return [Math.cos(angle), Math.sin(angle), weight / sum];
        });
    }

    async function prepare() {
        const current = ++version;
        materials = null;
        document.getElementById("export").disabled = true;
        el("Hint").textContent = "Preparing microscopy\u2026";
        try {
            if (["stack", "slice"].includes(texture.value)) await atlas.decode();
            else if (document.readyState !== "complete") {
                await new Promise(resolve => window.addEventListener("load", resolve, { once: true }));
            }
            if (!live || current !== version) return;
            if (texture.value === "stack" && renderVolume === undefined) {
                try { renderVolume = stack.renderer(); } catch { renderVolume = null; }
            }
            isVolume = texture.value === "stack" && Boolean(renderVolume);
            const directions = isVolume ? null : plane();
            extent = isVolume ? [1, 1, 382 / 633] : [1, image.height / image.width, 0];
            materials = snapshot.states.map(state => material(snapshot, state, directions));
            el("Signal").hidden = !isVolume;
            document.getElementById("export").disabled = false;
            hint();
            update();
        } catch (error) {
            if (current !== version) return;
            el("Hint").textContent = "Could not read this image. Choose another template or reopen the standalone page.";
            for (const card of cards) card.ctx.clearRect(0, 0, card.canvas.width, card.canvas.height);
            console.warn(error);
        }
    }

    function hint() {
        const section = snapshot.slab.section;
        const detail = isVolume ? `Ueda volume, 192 sections. Texture axes estimated in sections ${section - 11}\u2013${section + 12}.`
            : `${texture.value === "stack" ? "No WebGL: showing the optical section. " : ""}Flat section only. Pure depth shear can leave this plane unchanged.`;
        const legend = isVolume && el("Signal").value === "tension"
            ? " Projected model directions in occupied tiles: gray = slack, yellow to orange = increasing tension (0 to 4+ normalized units)."
            : "";
        el("Hint").textContent = `${detail}${legend} Drag to orbit. Dashed lines mark the unloaded shape when enabled.`;
    }

    function drawTension(ctx, i, view, m, scale, width, height) {
        const { slab, field, states } = snapshot;
        const z = ((slab.section - 1) / 191 - .5) * extent[2];
        const axis = (a, j, v) => a[j]*v[0] + a[j+1]*v[1] + a[j+2]*v[2];
        const line = (x, y, dx, dy, size, color) => {
            ctx.strokeStyle = color;
            ctx.lineWidth = size;
            ctx.beginPath();
            ctx.moveTo(x - dx, y - dy);
            ctx.lineTo(x + dx, y + dy);
            ctx.stroke();
        };
        ctx.setLineDash([]);
        ctx.lineCap = "round";
        slab.axes.forEach((n, j) => {
            if (!field.count[j]) return;
            const f = localFiber(results[i], n, states[i].localSupport[j]);
            const pos = [(j % field.grid + .5) / field.grid - .5, (Math.floor(j / field.grid) + .5) / field.grid - .5, z];
            const x = width / 2 + scale * axis(m, 0, pos), y = height / 2 + scale * axis(m, 3, pos);
            const dx = scale * axis(view, 0, f.vector) * .035, dy = scale * axis(view, 3, f.vector) * .035;
            const t = Math.min(1, f.tension / 4);
            line(x, y, dx, dy, width * .012, "#071722ce");
            line(x, y, dx, dy, width * (.004 + .004 * t), t < 1e-10 ? "#9baaba" : `rgb(255,${240 - 154*t},69)`);
        });
    }

    function camera() {
        const c = Math.cos(yaw), s = Math.sin(yaw), t = Math.sin(tilt), u = Math.cos(tilt);
        return [c, -s, 0, s*u, c*u, t, -s*t, -c*t, u];
    }
    function paint(fast = false) {
        if (!live || !materials || !results) return;
        const view = camera(), transforms = results.map(r => mul(view, r.F));
        const width = Math.min(fast ? 300 : 850, Math.round(cards[0].canvas.clientWidth * devicePixelRatio));
        if (width <= 1) return;
        const height = Math.round(.83 * width);
        // A single camera scale is essential for equal-load comparisons.
        let scale = width * .51;
        for (const m of [view, ...transforms]) {
            const span = row => extent.reduce((sum, e, j) => sum + e * Math.abs(m[row * 3 + j]), 0);
            scale = Math.min(scale, .94 * width / span(0), .94 * height / span(1));
        }
        for (const { canvas, ctx, i } of cards) {
            if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
            ctx.clearRect(0, 0, width, height);
            const m = transforms[i];
            if (isVolume) {
                // Trace screen rays back through (camera * F)^-1 in the unchanged
                // source volume. WebGL receives column-major coefficients.
                const channel = el("Signal").value;
                renderVolume({ axes: transpose(inverse(m)), extent, scale, fast, w: width, h: height,
                    channel: channel === "both" ? "both" : "shg" });
                ctx.globalAlpha = channel === "tension" ? .45 : 1;
                ctx.drawImage(gpu, 0, 0);
                ctx.globalAlpha = 1;
                if (channel === "tension") drawTension(ctx, i, view, m, scale, width, height);
            } else {
                ctx.save();
                ctx.setTransform(scale*m[0], scale*m[3], scale*m[1], scale*m[4], width/2, height/2);
                ctx.drawImage(image, -.5, -extent[1]/2, 1, extent[1]);
                ctx.restore();
            }
            function outline(a, original) {
                const p = (x, y, z) => [width/2 + scale*(a[0]*x + a[1]*y + a[2]*z),
                    height/2 + scale*(a[3]*x + a[4]*y + a[5]*z)];
                const box = [[-1,-1],[1,-1],[1,1],[-1,1]];
                const ring = z => box.map(([x,y]) => p(x/2,y*extent[1]/2,z*extent[2]/2));
                const front = ring(-1), back = ring(1);
                ctx.beginPath();
                for (const row of isVolume ? [front, back] : [front]) {
                    ctx.moveTo(...row[0]);
                    for (const point of row.slice(1)) ctx.lineTo(...point);
                    ctx.closePath();
                }
                if (isVolume) front.forEach((point, j) => { ctx.moveTo(...point); ctx.lineTo(...back[j]); });
                ctx.setLineDash(original ? [width/95, width/86] : []);
                ctx.lineWidth = width / 340;
                ctx.strokeStyle = original ? "#ffd7a6c7" : "#98eee3c4";
                ctx.stroke();
            }
            if (el("Ghost").checked && results[i].t > 0) outline(view, true);
            outline(m, false);
            ctx.font = `500 ${width / 31}px Plex, monospace`;
            ctx.fillStyle = "#caf5f2";
            ctx.fillText(isVolume ? "3D" : "2D", width*.045, height*.09);
            for (let j = 0; j < 3; j++) {
                const x = width * .115, y = height * .86;
                ctx.strokeStyle = ctx.fillStyle = ["#f4ad72", "#75eee3", "#b8c9ff"][j];
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x + view[j]*width*.065, y + view[3+j]*width*.065);
                ctx.stroke();
                ctx.fillText(names[j], x + view[j]*width*.09 - width*.009, y + view[3+j]*width*.09 + width*.01);
            }
        }
        clearTimeout(settle);
        if (fast) settle = setTimeout(() => paint(), 175);
    }

    function readouts() {
        const key = quantity.value;
        for (const { i, name, label, stats, table } of cards) {
            const r = results[i];
            const stretch = r.strains.map(e => Math.sqrt(1 + 2 * e) - 1);
            label.textContent = r.capped ? "Load limit" : `${pct(materials[i].k)} support`;
            label.classList.toggle("tx-limit", r.capped);
            const values = [["Max extension", pct(stretch[0])], ["Min extension", pct(stretch[2])],
                ["Path load", fmt(r.reaction)], ["von Mises", fmt(r.mises)]];
            stats.innerHTML = values.map(([l, v]) => `<span>${l}<b>${v}</b></span>`).join("");
            const matrix = names.slice(0, 3).map((axis, j) => `<tr><th>${axis}</th>${r[key].slice(3*j, 3*j+3)
                .map(v => `<td>${fmt(v)}</td>`).join("")}</tr>`).join("");
            table.innerHTML = `<h2>${name}</h2><table aria-label="${name} ${key}"><thead><tr><th></th><th>X</th><th>Y</th><th>Z</th></tr></thead>
                <tbody>${matrix}</tbody></table><p>Volume J = ${fmt(r.J)} &middot; Energy ${fmt(r.energy)}</p>
                <p>Stretched direction weight: ${r.recruited == null ? "n/a" : pct(r.recruited)}</p>`;
        }
        el("Explain").textContent = {
            F: "F maps original vectors to deformed ones. XY means X displacement per unit of original Y.",
            E: "E measures finite strain without rigid rotation. The diagonal entries are normal strains, and the off-diagonal entries capture shear.",
            sigma: "Cauchy stress acts on the current geometry. Diagonal terms are normal stresses; off-diagonal terms are shear stresses.",
        }[key] + " Load, stress and energy density are normalized, not MPa or newtons. Extensions are principal stretches minus one.";
        const limited = results.some(r => r.capped);
        el("Compare").textContent = (limited ? "Load limit reached: some matrices cannot match the intact load within the allowed range. "
            : match ? "Equal load: each matrix moves along the same path until its energy slope matches the intact matrix. "
            : "Equal strain: all three matrices have the same deformation. Compare their stresses and energy instead of their shapes. ") +
            "Sliders set the intact endpoint. Shear XY moves X along Y.";
    }
    function update(fast = false) {
        if (!live || !materials) return;
        const fraction = amount.valueAsNumber / 100;
        el("Percent").textContent = pct(fraction);
        fill(amount);
        controls.forEach((input, i) => {
            fill(input);
            input.previousElementSibling.querySelector("output").textContent = pct(endpoint[i]);
        });
        results = compare(endpoint, fraction, materials, match);
        readouts();
        paint(fast);
    }
    function stop() {
        cancelAnimationFrame(cycle);
        cycle = null;
        el("Cycle").innerHTML = '<svg><use href="#play"/></svg>Cycle load';
    }
    function resetCamera() { yaw = -.46; tilt = .71; }
    function reset() {
        stop();
        resetCamera();
        match = true;
        mark("Match", "match", "load");
        el("Ghost").checked = true;
        texture.value = "stack";
        el("Signal").value = "both";
        quantity.value = "E";
        preset("x");
    }
    for (const card of cards) {
        const canvas = card.canvas;
        canvas.onpointerdown = e => {
            canvas.setPointerCapture(e.pointerId);
            drag = { x: e.clientX, y: e.clientY, yaw, tilt };
        };
        canvas.onpointermove = e => {
            if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
            yaw = drag.yaw + (e.clientX - drag.x) * .012;
            tilt = drag.tilt + (e.clientY - drag.y) * .012;
            paint(true);
        };
        canvas.onlostpointercapture = () => { drag = null; paint(); };
        canvas.onkeydown = e => {
            if (e.key === "Home") resetCamera();
            else if (e.key === "ArrowLeft" || e.key === "ArrowRight") yaw += e.key === "ArrowLeft" ? -.1 : .1;
            else if (e.key === "ArrowUp" || e.key === "ArrowDown") tilt += e.key === "ArrowUp" ? -.1 : .1;
            else return;
            e.preventDefault();
            paint(true);
        };
    }
    for (const b of el("Presets").children) b.onclick = () => { stop(); preset(b.dataset.preset); update(); };
    for (const b of el("Match").children) b.onclick = () => {
        match = b.dataset.match === "load";
        mark("Match", "match", b.dataset.match);
        update();
    };
    el("Camera").onclick = () => { resetCamera(); paint(); };
    el("Ghost").onchange = () => paint();
    el("Reset").onclick = () => { reset(); prepare(); };
    amount.oninput = () => { stop(); update(true); };
    el("Zero").onclick = () => { stop(); amount.value = 0; update(); };
    el("Full").onclick = () => { stop(); amount.value = 100; update(); };
    texture.onchange = () => { stop(); prepare(); };
    el("Signal").onchange = () => { hint(); paint(); };
    quantity.onchange = () => { if (materials) readouts(); };
    el("Cycle").onclick = () => {
        if (cycle != null) { stop(); paint(); return; }
        const start = performance.now();
        el("Cycle").innerHTML = '<svg><use href="#pause"/></svg>Pause';
        function tick(now) {
            amount.value = 50 - 50 * Math.cos((now - start) * Math.PI / 2600);
            update(true);
            cycle = requestAnimationFrame(tick);
        }
        cycle = requestAnimationFrame(tick);
    };
    gpu.addEventListener("webglcontextlost", e => { e.preventDefault(); renderVolume = null; if (live) prepare(); });
    gpu.addEventListener("webglcontextrestored", () => { renderVolume = undefined; if (live) prepare(); });
    window.addEventListener("resize", () => paint(true));
    document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
    function exportRows() {
        const { field, config, step, slab } = snapshot;
        return results.map((r, i) => {
            const row = { state: labels[i], template: texture.value, geometry: isVolume ? "3D" : "2D",
                step, field_origin_x_um: field.origin[0], section: slab.section, ...config, support: materials[i].k,
                comparison: match ? "load" : "strain", fraction: amount.valueAsNumber / 100,
                path_position: r.t, capped: r.capped, normalized_path_load: r.reaction,
                J: r.J, normalized_energy: r.energy, normalized_mises: r.mises, recruited: r.recruited };
            endpoint.forEach((v, j) => { row[`endpoint_${names[j]}`] = v; });
            for (const group of ["F", "E", "sigma", "strains"]) r[group].forEach((v, j) => {
                row[group === "strains" ? `principal_E_${j + 1}` : `${group}_${names[Math.floor(j / 3)]}${names[j%3]}`] = v;
            });
            return row;
        });
    }
    reset();
    return {
        show(state) {
            snapshot = state;
            live = true;
            el("Source").innerHTML = `Model comparison at <a href="#matrix">Matrix rescue step ${state.step}</a> &middot; ${state.field.cells.length} candidates. Load all three states without changing their biology.`;
            prepare();
        },
        hide() { live = false; stop(); clearTimeout(settle); },
        exportRows,
    };
}
