"use strict";

function createTissue() {
    const el = id => document.getElementById(id);
    const age = el("skinAge"), post = el("postYears");
    const net = Dermis.patch();
    const params = { ...Dermis.defaults };
    const arms = { baseline: "Unchanged", cells: "Young cells", matrix: "Young matrix", both: "Both young" };
    const pct = x => (100 * x).toFixed(1) + "%";
    const fold = x => x.toFixed(2) + "\u00d7";
    const names = Object.keys(arms);
    const view = tissueView(el("dermis"), pick);
    let selected = 56, arm = "baseline", history, samples, probe, timer, referenceLoad, injury = false;
    let noiseSeed = 17, youngMotion;

    for (const name of names) {
        el("swaps").insertAdjacentHTML("beforeend", `<button data-arm="${name}">
            <span>${arms[name]}</span><b></b><i></i><small></small></button>`);
        el("swaps").lastElementChild.onclick = () => {
            pause();
            arm = name;
            update();
        };
    }

    function rebuild() {
        pause();
        for (const key of Object.keys(params)) params[key] = Number(el("skin-" + key).checked);
        history = Dermis.series(net, params);
        referenceLoad = Dermis.load(history[0]).stiffness;
        youngMotion = Dermis.motion(history[0], params, noiseSeed);
        const old = Dermis.measure(history.at(-1), params);
        const rows = [
            ["Isolated cell output", "68.3%", pct(old.capacity), "Input ratio"],
            ["Cell contact", "58%", pct(old.contact), "Calibration"],
            ["Cell spreading", "50%", pct(old.spread), "Comparison"],
            ["Tissue procollagen", "32%", pct(old.synthesis), "Comparison"],
        ];
        el("skinEvidence").innerHTML = `<thead><tr><th>Readout</th><th>Study 80+</th><th>Model at 80</th><th>Use</th></tr></thead>
            <tbody>${rows.map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody>`;
        update();
    }

    function drawMotion(state) {
        const measured = Dermis.motion(state, params, noiseSeed);
        const rms = measured.rms / youngMotion.rms;
        const traction = measured.traction / youngMotion.traction;
        el("motionReadout").innerHTML = `<div><b>${pct(rms)}</b>RMS movement</div>
            <div><b>${pct(traction)}</b>Force transmitted</div>`;
        el("motionNote").textContent = "Both values are relative to age 25. " +
            (rms > 1.0005 && traction < 0.9995
                ? "This patch moves more under noise but transmits less force when cells contract."
                : "This comparison does not show greater movement with lower transmitted force.");
        el("motionState").textContent = `${arms[arm]} at ${age.value}${injury ? ` + ${post.value} yr after cut` : ""}`;
        const chart = el("motionChart");
        const max = Math.ceil(2 * Math.max(...youngMotion.trace, ...measured.trace) / youngMotion.rms) / 2;
        const path = trace => trace.map((v, i) =>
            `${i ? "L" : "M"}${(40 + i * 458 / (trace.length - 1)).toFixed(2)},${(110 - v / youngMotion.rms / max * 97).toFixed(2)}`
        ).join("");
        chart.innerHTML = [0, max / 2, max].map(v => {
            const y = 110 - 97 * v / max;
            return `<path d="M40 ${y}H498" stroke="#dde7e8" stroke-width="1"/>
                <text x="34" y="${y + 4}" text-anchor="end">${v}\u00d7</text>`;
        }).join("") + `<text x="40" y="126">0</text><text x="498" y="126" text-anchor="end">24 model time units</text>
            <path d="${path(measured.trace)}" stroke="#087f76"/>
            <path d="${path(youngMotion.trace)}" stroke="#cf702f" stroke-dasharray="4 3"/>`;
    }

    function pick(id) {
        selected = id;
        update();
    }

    function update() {
        const current = age.valueAsNumber;
        const at = history[current - 25];
        el("skinAgeLabel").textContent = current;
        age.style.setProperty("--portion", `${100 * (current - 25) / 55}%`);
        samples = names.map(name => Dermis.swap(at, history[0], name));
        const yields = samples.map(s => Dermis.measure(s, params).synthesis);
        const swaps = el("swaps").children;
        for (let i = 0; i < names.length; i++) {
            const button = swaps[i];
            button.setAttribute("aria-pressed", arm === names[i]);
            const cells = i === 1 || i === 3 ? 25 : current;
            const matrix = i >= 2 ? 25 : current;
            button.querySelector("b").textContent = pct(yields[i]);
            button.querySelector("i").style.setProperty("--yield", pct(yields[i]));
            button.querySelector("small").textContent = `Cells ${cells} \u00b7 Matrix ${matrix}`;
        }
        const larger = yields[1] > yields[2] ? "cell capacity" : "the matrix";
        el("swapFinding").textContent = Math.abs(yields[1] - yields[2]) < 0.0005
            ? "The two single swaps give the same output in this condition."
            : `At ${current}, restoring ${larger} alone has the larger immediate effect on synthesis. These are hypothetical swaps before any injury, not measured treatment effects.`;
        const state = samples[names.indexOf(arm)];
        probe = injury ? Dermis.challenge(state, params, selected) : null;
        el("injuryTime").hidden = !injury;
        el("cutMatrix").querySelector("span").textContent = injury ? "Undo injury" : "Injure matrix";
        render();
    }

    function render() {
        const row = probe?.[post.valueAsNumber];
        const state = row?.state ?? samples[names.indexOf(arm)];
        const load = Dermis.load(state);
        const mode = el("tissueLayer").value;
        const active = Dermis.cells(state, params);
        const c = active[selected], stats = Dermis.measure(state, params);
        const metric = ([name, value]) => `<div><span>${name}</span><strong>${value}</strong></div>`;
        el("sceneState").textContent = row ? `Injury +${row.year} yr` : arms[arm];
        el("bundleKey").textContent = mode === "load" ? "Lower load" : "Collagen";
        el("linkKey").textContent = mode === "load" ? "Higher load" : "Glycation";
        el("tissueStats").innerHTML = [
            ["Collagen synthesis", pct(stats.synthesis)], ["Intact collagen", pct(stats.intact)],
            ["Glycated fraction", pct(stats.glycatedFraction)], ["Relative stiffness", pct(load.stiffness / referenceLoad)],
        ].map(metric).join("");
        el("cellName").textContent = "#" + (selected + 1);
        el("cellReadings").innerHTML = [
            ["Boundary touching collagen", pct(c.contact)], ["TGF-&beta; response proxy", pct(c.signal)],
            ["MMP-1 breakdown drive", fold(c.mmp)], ["Collagen synthesis", pct(c.synthesis)],
        ].map(metric).join("");
        if (row) {
            post.style.setProperty("--portion", `${20 * row.year}%`);
            el("postLabel").textContent = row.year;
            el("gapClosed").textContent = `${pct(row.recovery)} of stiffness gap closed`;
            el("cellNote").textContent = `65% of local fibers cut at year 0. Stiffness now: ${pct(row.stiffness / referenceLoad)} vs ${pct(row.reference / referenceLoad)} in the uninjured twin. A negative recovery means the gap grew.`;
        } else {
            el("cellNote").textContent = params.feedback
                ? "As a cell loses collagen contact, it spreads less, makes less collagen and produces more collagenase. Select a cell to test a local injury."
                : "Feedback is off. Attachment still changes shape but no longer regulates synthesis or breakdown.";
        }
        view.show({ state, active, selected, mode, load });
        drawMotion(state);
    }

    function pause() {
        clearInterval(timer);
        timer = null;
        el("skinPlay").querySelector("span").textContent = age.value === "80" ? "Replay aging" : "Play aging";
        el("skinPlay").querySelector("use").setAttribute("href", "#play");
    }

    function exportRows() {
        function record(state, experiment, condition, r) {
            const motion = experiment === "history" ? null : Dermis.motion(state, params, noiseSeed);
            return {
                experiment, condition, age: state.age, seed: net.seed, ...params, ...Dermis.measure(state, params),
                relativeStiffness: (r?.stiffness ?? Dermis.load(state).stiffness) / referenceLoad,
                cell: selected + 1, cellOutput: Dermis.cells(state, params)[selected].synthesis,
                yearsAfterCut: r?.year, twinRelativeStiffness: r && r.reference / referenceLoad, recovery: r?.recovery,
                noiseSeed, relativeRms: motion && motion.rms / youngMotion.rms,
                relativeTraction: motion && motion.traction / youngMotion.traction,
            };
        }
        return [
            ...history.map(s => record(s, "history", "baseline")),
            ...samples.map((s, i) => record(s, "swap", names[i])),
            ...(probe || []).map(r => record(r.state, "injury", arm, r)),
        ];
    }

    age.oninput = () => { pause(); update(); };
    post.oninput = render;
    el("previousCell").onclick = () => pick((selected + net.nodes.length - 1) % net.nodes.length);
    el("nextCell").onclick = () => pick((selected + 1) % net.nodes.length);
    el("tissueLayer").onchange = render;
    el("skinHome").onclick = view.reset;
    el("noiseAgain").onclick = () => {
        youngMotion = Dermis.motion(history[0], params, ++noiseSeed);
        drawMotion(probe?.[post.valueAsNumber].state ?? samples[names.indexOf(arm)]);
    };
    el("cutMatrix").onclick = () => {
        pause();
        injury = !injury;
        post.value = 0;
        update();
    };
    el("skinPlay").onclick = () => {
        if (timer) return pause();
        if (age.value === "80") age.value = 25;
        injury = false;
        arm = "baseline";
        update();
        el("skinPlay").querySelector("span").textContent = "Pause aging";
        el("skinPlay").querySelector("use").setAttribute("href", "#pause");
        timer = setInterval(() => {
            age.stepUp();
            update();
            if (age.value === "80") pause();
        }, 180);
    };
    el("skinReset").onclick = () => {
        selected = 56;
        noiseSeed = 17;
        age.value = 80;
        arm = "baseline";
        injury = false;
        el("tissueLayer").value = "network";
        for (const key of Object.keys(params)) el("skin-" + key).checked = true;
        view.reset();
        rebuild();
    };
    for (const key of Object.keys(params)) el("skin-" + key).onchange = rebuild;
    rebuild();
    return { exportRows, pause };
}
