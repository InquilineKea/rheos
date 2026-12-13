"use strict";

function createMatrixView(download, openVolume) {
    const el = name => document.getElementById("mx" + name);
    const lab = document.getElementById("matrix"), atlas = document.getElementById("stackAtlas");
    const { end, pulse, references, load, simulate } = MatrixExperiment;
    const { genes, slabs } = MatrixData;
    const fields = MatrixData.fields.map((_, i) => MatrixExperiment.field(MatrixData, i));
    const time = el("Time"), plot = el("Plot"), map = el("Map"), setup = el("Setup");
    const percent = v => `${(100 * v).toFixed(1)}%`;
    const mp = v => `${v.toFixed(3)} MPa`;
    const step = () => time.valueAsNumber;
    const int = name => Number(el(name).value);
    const range = input => input.style.setProperty("--portion", `${100 * (input.valueAsNumber - +input.min) / (input.max - input.min)}%`);
    const choose = (group, button) => {
        for (const b of el(group).children) b.setAttribute("aria-pressed", b === button);
    };
    let field, slab, config, result, focus, sample, fit, activeScale, frame, arm;

    for (const gene of genes) el("Gene").add(new Option(gene, gene));
    slabs.forEach((s, i) => el("Slab").add(new Option(`Slice ${s.section}`, i, i === 4, i === 4)));
    CollagenData.samples.forEach((s, i) => {
        const label = `${s.id} \u00b7 age ${s.age}${s.e1 == null ? " \u00b7 no fit" : ""}`;
        el("Sample").add(new Option(label, i, s.id === "S22", s.id === "S22"));
    });
    const rough = CollagenData.roughness.reticular.map(row => (row.reduce((a, b) => a + b) / row.length).toFixed(1));
    el("Rough").textContent = `He et al.: mean reticular roughness ${rough[0]} vs ${rough[1]} nm (younger vs older; six digitized points each).`;
    const stage = el("Fibers"), fibers = stage.getContext("2d"), ctx = map.getContext("2d");
    const bg = document.createElement("canvas");
    bg.width = bg.height = map.width;

    function selectField() {
        field = fields[int("Field")];
        const context = bg.getContext("2d");
        context.fillStyle = "#071b29";
        context.fillRect(0, 0, map.width, map.height);
        context.fillStyle = "#617f9177";
        const scale = map.width / 633;
        for (const point of field.points) {
            if (point.candidate) continue;
            context.beginPath();
            context.arc(point.x * scale, point.y * scale, 3.5, 0, 2 * Math.PI);
            context.fill();
        }
        focus = nearest(316, 316);
        const [x, y] = field.origin;
        el("FieldInfo").textContent = `D004, eyebrow skin, age 45. ${field.cells.length} candidates among ${field.points.length} retained objects in this window (origin ${x}, ${y} \u00b5m). The three adjacent fields come from one section, not three donors.`;
    }

    function nearest(x, y) {
        let distance = Infinity, best = 0;
        field.cells.forEach((c, i) => {
            const d = (x - c.x) ** 2 + (y - c.y) ** 2;
            if (d < distance) { distance = d; best = i; }
        });
        return best;
    }

    function inspect() {
        const c = field.cells[focus];
        el("Focus").textContent = `Candidate ${focus + 1}/${field.cells.length} \u00b7 COL1A1 ${c.genes.COL1A1} \u00b7 TGFBR2 ${c.genes.TGFBR2}`;
        el("CellID").textContent = `Baysor ${c.id} \u00b7 ${c.total} transcripts. Slide position ${(field.origin[0] + c.x).toFixed(1)}, ${(field.origin[1] + c.y).toFixed(1)} \u00b5m.`;
        el("Counts").innerHTML = genes.map(g => `<button data-gene="${g}" aria-pressed="${el("Gene").value === g}">${g}<b>${c.genes[g]}</b></button>`).join("");
        const gene = el("Gene").value;
        el("MapCaption").textContent = gene === "output" ? "Model output \u00b7 amber 0 to cyan 100%"
            : `RNA counts \u00b7 ${gene} \u00b7 0 to 10+`;
    }

    function paintCells(r) {
        const scale = map.width / 633, gene = el("Gene").value, model = gene === "output";
        const picked = field.cells[focus];
        ctx.drawImage(bg, 0, 0);
        field.cells.forEach((c, i) => {
            const t = model ? r.cellOutput[i] : Math.min(c.genes[gene] / 10, 1);
            ctx.fillStyle = model ? `rgb(${255 - 180 * t},${147 + 84 * t},${68 + 149 * t})`
                : t ? `rgb(255,${158 + 91 * t},${63 + 116 * t})` : "#54748d";
            ctx.beginPath();
            ctx.arc(c.x * scale, c.y * scale, model ? 5 + 4 * r.localSpread[c.tile] : 4 + 7 * t, 0, 2 * Math.PI);
            ctx.fill();
        });
        ctx.beginPath();
        ctx.arc(picked.x * scale, picked.y * scale, 20, 0, 2 * Math.PI);
        ctx.strokeStyle = "#071724";
        ctx.lineWidth = 10;
        ctx.stroke();
        ctx.strokeStyle = "white";
        ctx.lineWidth = 5;
        ctx.stroke();
        el("Local").textContent = `Model \u00b7 ${percent(r.cellOutput[focus])} output`;
    }

    function paintGrid(canvas, values, limit) {
        const context = canvas.getContext("2d"), n = field.grid, size = canvas.width / n;
        values.forEach((v, i) => {
            const t = Math.min(1, v / limit);
            context.fillStyle = `rgb(${8 + 236 * t ** 3},${30 + 197 * t},${52 + 122 * Math.sin(t * 2.8)})`;
            context.fillRect(i % n * size, Math.floor(i / n) * size, size, size);
        });
    }

    function paintFibers(r) {
        let text;
        if (el("Layer").value === "stress") {
            const limit = Math.max(.01, ...result.rescue[0].localStress);
            paintGrid(stage, r.localStress, limit);
            text = `Model \u00b7 0 to ${mp(limit)} \u00b7 light = high`;
        } else {
            const i = slab.section - 1;
            if (atlas.naturalWidth) {
                fibers.drawImage(atlas, i % 16 * 224, Math.floor(i / 16) * 224, 224, 224, 0, 0, stage.width, stage.height);
            }
            text = `Ueda #${slab.section} \u00b7 collagen cyan / elastin red`;
        }
        stage.setAttribute("aria-label", text);
        el("FiberCaption").textContent = text;
    }

    function chart() {
        const w = Math.max(240, plot.clientWidth), h = 170;
        const x = i => 37 + i / end * (w - 49), y = v => 141 - v * 115;
        const metric = el("Metric").value;
        plot.setAttribute("viewBox", `0 0 ${w} ${h}`);
        const line = rows => rows.map((r, i) => `${x(i)},${y(r[metric])}`).join(" ");
        plot.innerHTML = [0, .5, 1].map(v => `<path class="guide" d="M37 ${y(v)}H${w - 12}"/>
            <text x="30" y="${y(v) + 4}" text-anchor="end">${100 * v}%</text>`).join("") +
            [0, 20, 40, 60, 80].map(i => `<text x="${x(i)}" y="162" text-anchor="middle">${i}</text>`).join("") +
            `<text x="${x(1)}" y="13">Damage</text><text x="${x(pulse) + 5}" y="13">Repair</text>
            <path stroke="#83999d" stroke-dasharray="3 4" d="M${x(pulse)} 6V141"/>
            <polyline points="${line(result.rescue)}" stroke="#087f76" stroke-width="3"/>
            <polyline points="${line(result.control)}" stroke="#b7581d" stroke-width="2" stroke-dasharray="6 5"/>
            <path class="cursor" id="mxCursor" d="M0 19V141"/>
            <circle id="mxMark" r="4.5" stroke="white" fill="#087f76"/>`;
        const i = step();
        el("Cursor").setAttribute("transform", `translate(${x(i)} 0)`);
        el("Mark").setAttribute("cx", x(i));
        el("Mark").setAttribute("cy", y(result.rescue[i][metric]));
    }

    function evidence(r) {
        const noPulse = result.control[step()], repaired = result.rescue[step()];
        if (activeScale === "nano") {
            el("Packing").textContent = `Step ${step()}: ${percent(r.gap)} gapped patches in the displayed arm. Assumed packing factor: ${percent((1 - r.gap) / (1 - references.gaps))}.`;
        } else if (activeScale === "micro") {
            const stress = code => mp(load(config.strain, config.axis, code).stress);
            el("Li").textContent = `At ${percent(config.strain)} engineering strain along ${config.axis.toUpperCase()} (E = ${result.green.toFixed(3)}), the digitized curves give approximately ${stress("1A")} uniform and ${stress("1C")} heterogeneous.`;
            el("LiLocal").textContent = `Selected candidate's tile, model ${config.architecture}: ${mp(r.localStress[field.cells[focus].tile])} after accounting for local support at step ${step()}.`;
        } else if (activeScale === "volume") {
            const moments = slab[config.axis];
            paintGrid(el("Orientation"), moments, 1);
            el("SlabInfo").textContent = `Movie sections ${slab.section - 11}\u2013${slab.section + 12}, 12 \u00d7 12 tiles, pull ${config.axis.toUpperCase()}. Moment range ${Math.min(...moments).toFixed(3)}\u2013${Math.max(...moments).toFixed(3)} on a 0\u20131 scale.`;
        } else if (activeScale === "tissue") {
            const before = result.rescue[pulse - 1];
            el("Check").innerHTML = [["Contact", references.olderContact, before.contact],
                ["Spreading", references.olderSpread, before.spread], ["Procollagen", references.olderOutput, before.output]]
                .map(([name, measured, modeled]) => `<tr><td>${name}</td><td>${percent(measured)}</td><td>${percent(modeled)}</td></tr>`).join("");
            el("Zhou").textContent = `${sample.id}: observed maximum ${mp(sample.maxStress)} at ${percent(sample.maxStrain)} strain. ${fit ? `Fitted intact stress at ${percent(config.strain)}: ${mp(fit.stress(config.strain))}.` : "Initial modulus missing. No stress curve or projection."}`;
            el("Transfer").textContent = fit ? `Step ${step()} projection: ${mp(fit.stress(config.strain) * repaired.support)} with repair vs ${mp(fit.stress(config.strain) * noPulse.support)} without.` : "";
        }
    }

    function render() {
        const i = step(), r = result.rescue[i], c = result.control[i], key = el("Metric").value;
        range(time);
        el("Phase").textContent = `Step ${i} / ${end}`;
        el("Clock").textContent = `Step ${i} \u00b7 ${percent(result[arm][i].output)} output`;
        el("A").textContent = percent(r[key]);
        el("B").textContent = percent(c[key]);
        el("Basis").textContent = key === "contact" ? "Fraction of the cell boundary in contact." :
            key === "occupancy" ? "Fraction of dermal volume occupied by bundles." : "Relative to the intact starting state.";
        const diff = (r.output - c.output) * 100, bounds = result.bounds[i];
        el("Gain").textContent = `Collagen output: ${diff > 0 ? "+" : ""}${diff.toFixed(1)} percentage points`;
        el("Result").textContent = !config.feedback ? "Feedback off: damage can change contact, but not output."
            : !config.restoration ? "No matrix is restored. Both trajectories coincide."
            : !i ? "Both runs start with identical cells and intact matrix."
            : i < pulse ? "The runs are identical until the matrix pulse at step 31."
            : i === pulse ? "The matrix changes now. Both cell signals still carry their pre-repair state."
            : `Step ${i}: ${percent(r.output)} of initial output with repair vs ${percent(c.output)} without. This is a model prediction.`;
        el("Range").textContent = `Across nine placements: ${(bounds.low * 100).toFixed(1)} to ${(bounds.high * 100).toFixed(1)} points. This range is not a confidence interval.`;
        paintFibers(result[arm][i]);
        paintCells(result[arm][i]);
        chart();
        evidence(result[arm][i]);
    }

    function run() {
        if (field !== fields[int("Field")]) selectField();
        slab = slabs[int("Slab")];
        config = {
            strain: int("Load") / 100, axis: el("Axis").value, architecture: el("Arch").value,
            occupancy: int("Occupancy") / 100, gaps: int("Gaps") / 100, restoration: int("Dose") / 100,
            feedback: Number(el("Feedback").checked), useRNA: el("RNA").checked,
        };
        for (const input of setup.querySelectorAll("input[type=range]")) {
            range(input);
            setup.querySelector(`output[for="${input.id}"]`).textContent = `${input.value}%`;
        }
        result = simulate(field, slab, config);
        sample = CollagenData.samples[int("Sample")];
        fit = Collagen.fit(sample);
        inspect();
        render();
    }

    function pause() {
        cancelAnimationFrame(frame);
        frame = null;
        el("Play").innerHTML = `<svg><use href="#play"/></svg>${step() === end || !step() ? "Run experiment" : "Resume"}`;
    }
    el("Play").onclick = () => {
        if (frame != null) return pause();
        if (step() === end) time.value = 0;
        const first = step(), start = performance.now();
        el("Play").innerHTML = '<svg><use href="#pause"/></svg>Pause';
        function tick(now) {
            const next = Math.min(end, first + Math.floor((now - start) / 125));
            if (next !== step()) { time.value = next; render(); }
            if (next === end) pause();
            else frame = requestAnimationFrame(tick);
        }
        render();
        frame = requestAnimationFrame(tick);
    };
    time.oninput = () => { pause(); render(); };
    for (const button of lab.querySelectorAll("[data-step]")) {
        button.onclick = () => { time.value = button.dataset.step; time.oninput(); };
    }
    plot.onclick = event => {
        const box = plot.getBoundingClientRect();
        time.value = end * (event.clientX - box.left - 37) / (box.width - 49);
        time.oninput();
    };
    setup.oninput = run;
    setup.onsubmit = e => e.preventDefault();
    el("Sample").onchange = run;
    for (const b of el("Arm").children) b.onclick = () => {
        arm = b.dataset.arm;
        choose("Arm", b);
        if (result) render();
    };
    el("Layer").onchange = el("Metric").onchange = render;
    el("Gene").onchange = () => { inspect(); render(); };
    function selectCell(index) {
        focus = (index + field.cells.length) % field.cells.length;
        inspect();
        render();
    }
    el("Prev").onclick = () => selectCell(focus - 1);
    el("Next").onclick = () => selectCell(focus + 1);
    map.onkeydown = e => {
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        selectCell(focus + (["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 1));
    };
    map.onclick = e => {
        const bounds = map.getBoundingClientRect();
        selectCell(nearest((e.clientX - bounds.left) * 633 / bounds.width, (e.clientY - bounds.top) * 633 / bounds.height));
    };
    el("Counts").onclick = e => {
        const button = e.target.closest("button");
        if (!button) return;
        el("Gene").value = button.dataset.gene;
        el("Gene").onchange();
        el("Counts").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    };
    function scale(button) {
        activeScale = button.dataset.scale;
        choose("Scales", button);
        for (const block of lab.querySelectorAll("[data-evidence]")) block.hidden = block.dataset.evidence !== activeScale;
        if (result) evidence(result[arm][step()]);
    }
    for (const b of el("Scales").children) b.onclick = () => scale(b);
    [...el("Nano").children].forEach((b, i) => {
        b.onclick = () => {
            choose("Nano", b);
            el("Nano").parentElement.querySelectorAll("img").forEach((img, j) => { img.hidden = i !== j; });
            el("NanoCaption").textContent = ["Control skin, raw SEM tile r4-c7. Crop width about 3.5 \u00b5m.",
                "Huang Fig. 2: four patch types on AFM topography.", "Huang Fig. 3: one worked example, not a cohort average."][i];
        };
    });
    el("OpenVolume").onclick = () => openVolume({ strain: config.strain, axis: config.axis, section: slab.section });
    function reset() {
        setup.reset();
        result = null;
        field = null;
        time.value = end;
        pause();
        for (const name of ["Layer", "Gene", "Metric"]) el(name).selectedIndex = 0;
        el("Sample").value = CollagenData.samples.findIndex(s => s.id === "S22");
        el("Arm").firstElementChild.click();
        el("Nano").firstElementChild.click();
        scale(el("Scales").querySelector('[data-scale="cells"]'));
        run();
    }
    el("Reset").onclick = reset;
    document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
    atlas.addEventListener("load", () => { if (result) paintFibers(result[arm][step()]); });
    window.addEventListener("resize", () => { if (!lab.hidden && result) chart(); });

    function metadata() {
        return { ...config, merfish: "S-BIAD2376_D004_SKIN_NS_S03_R01", origin_x_um: field.origin[0],
            origin_y_um: field.origin[1], candidates: field.cells.length, ueda_section: slab.section,
            li_green_strain: result.green, li_digitized_MPa: result.stress, zhou_sample: sample.id,
            zhou_fit_MPa: fit?.stress(config.strain) ?? "", pulse_step: pulse };
    }
    el("CellExport").onclick = () => {
        const i = step(), r = result.rescue[i], c = result.control[i];
        const rows = field.cells.map((point, j) => ({
            ...metadata(), step: i, id: `Baysor:${point.id}`, x_um: point.x, y_um: point.y,
            observed_total: point.total, ...point.genes, model_tile: point.tile,
            model_repair_MPa: r.localStress[point.tile], model_control_MPa: c.localStress[point.tile],
            model_repair: r.cellOutput[j], model_control: c.cellOutput[j],
        }));
        download(rows, "rheos-merfish-candidates.csv");
    };
    function exportRows() {
        const arm = (r, prefix) => {
            const values = {};
            for (const key of ["occupancy", "gap", "contact", "spread", "smad", "yap", "output", "support"]) {
                values[`${prefix}_${key}`] = r[key];
            }
            values[`${prefix}_micro_MPa`] = r.stress;
            values[`${prefix}_tissue_MPa`] = fit ? fit.stress(config.strain) * r.support : "";
            return values;
        };
        return result.rescue.map((r, i) => ({
            ...metadata(), step: i, ...arm(r, "repair"), ...arm(result.control[i], "control"),
            gain_low: result.bounds[i].low, gain_high: result.bounds[i].high,
        }));
    }
    function snapshot() {
        if (!result) reset();
        const i = step();
        return { step: i, arm, config, field, slab, states: [result.rescue[0], result.control[i], result.rescue[i]] };
    }
    return { show() { if (result) render(); else reset(); }, snapshot, exportRows, pause };
}
