"use strict";

function createCollagenView() {
    const el = id => document.getElementById(id);
    const { roughness, samples, bundles, s22Angles, s22Orientation } = CollagenData;
    const average = row => row.reduce((a, b) => a + b, 0) / row.length;
    const percent = value => `${(value * 100).toFixed(1)}%`;
    const validation = Collagen.evaluate(samples);
    const selector = el("specimen");
    const strain = el("stretch");
    const scrub = el("frameScrub");
    const widthModel = el("widthModel");
    let sample, model, frameStrain, animation, series;

    const scales = {
        afm: "Atomic force microscopy of air-dried skin. Select Detail to inspect the boxed regions. The overview crops exclude the original scale bars.",
        inset: "Magnified regions from the white boxes. The authors identify intact fibrils with white arrows and fragments with red arrows. Scale bars: 500 nm.",
        stain: "Sirius red stain shows collagen bundles across a larger field. Compare the spaces between bundles. Scale bars: 100 \u00b5m.",
    };
    function microscopy(type) {
        for (const image of el("microPair").querySelectorAll("img")) image.hidden = image.dataset.method !== type;
        for (const button of el("imageMethod").querySelectorAll("button")) {
            button.setAttribute("aria-pressed", button.dataset.method === type);
        }
        el("methodNote").textContent = scales[type];
    }
    for (const button of el("imageMethod").querySelectorAll("button")) button.onclick = () => microscopy(button.dataset.method);

    function drawGroups() {
        const groups = roughness[el("dermalLayer").value];
        const means = groups.map(average);
        const x = value => 35 + 3.15 * value;
        el("roughPlot").innerHTML = [0, 25, 50, 75, 100].map(v =>
            `<path class="guide" d="M${x(v)} 26V159"/><text x="${x(v)}" y="178" text-anchor="middle">${v}</text>`
        ).join("") + groups.map((values, i) => {
            const y = 50 + i * 78;
            return `<g class="series-${i}"><text x="5" y="${y - 30}">${i ? "Older" : "Younger"} group</text>
                <text class="plot-value" x="365" y="${y - 30}" text-anchor="end">~${means[i].toFixed(1)} nm</text>
                <path class="guide" d="M35 ${y}H350"/>
                ${values.map((v, j) => `<circle cx="${x(v)}" cy="${y + (j % 3 - 1) * 10}" r="4.4"><title>~${v} nm</title></circle>`).join("")}
                <path class="mean-line" d="M${x(means[i])} ${y - 18}v36"/></g>`;
        }).join("");
        el("roughFinding").textContent = `The older group had about ${(means[1] / means[0]).toFixed(1)} times the mean surface roughness in this layer.`;
    }
    el("dermalLayer").onchange = drawGroups;
    el("bundleData").innerHTML = [
        ["stiffness", "Stiffness", "mN/nm"],
        ["hardness", "Hardness", "GPa"],
    ].map(([key, name, unit]) => `<tr><th scope="row">${name} <small>(${unit})</small></th>` +
        bundles.map(b => `<td>${b[key]} &plusmn; ${b[key + "SEM"]}</td>`).join("") + "</tr>").join("");

    function choose(initialStrain) {
        sample = samples.find(row => row.id === selector.value);
        model = Collagen.fit(sample);
        strain.max = Math.round(sample.maxStrain * 100);
        if (initialStrain != null) strain.value = initialStrain;
        strain.disabled = !model;
        el("strainControl").hidden = !model;
        el("modelKey").hidden = !model;
        el("strainMax").textContent = strain.max + "%";
        el("sampleMetrics").innerHTML = [
            ["Donor age", `${sample.age} yr`], ["Fiber density", (sample.density * 100).toFixed(0) + "%"],
            ["Fiber thickness", `${sample.thickness} \u00b1 ${sample.thicknessSE} \u00b5m`],
            ["3D orientation index", sample.orientation.toFixed(2)],
            ["Initial modulus", sample.e1 == null ? "Not reported" : `${sample.e1} MPa`],
            ["Linear modulus", `${sample.e2.toFixed(2)} MPa`],
            ["Maximum stress", `${sample.maxStress.toFixed(2)} MPa`],
            ["Strain at half stress", percent(sample.midStrain)],
        ].map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join("");
        const diff = model ? (model.halfStrain - sample.midStrain) * 100 : 0;
        el("checkFit").textContent = model
            ? `Half-maximum stress: ${percent(sample.midStrain)} strain measured, ${percent(model.halfStrain)} modeled (${diff > 0 ? "+" : ""}${diff.toFixed(1)} percentage points).`
            : `No initial modulus was reported for ${sample.id}. Only measured points are shown.`;
        for (const button of el("agePlot").querySelectorAll("[data-id]")) {
            button.setAttribute("aria-pressed", button.dataset.id === sample.id);
        }
        drawLoad(true);
    }

    function drawLoad(rebuild = false) {
        const xmax = sample.maxStrain;
        const ymax = Math.ceil(sample.maxStress);
        const x = e => 51 + 401 * e / xmax;
        const y = s => 189 - 151 * s / ymax;
        if (rebuild) drawLoadAxes(x, y, xmax, ymax);
        if (!model) return;
        const e = strain.valueAsNumber / 100;
        const stress = model.stress(e);
        el("stressCursor").setAttribute("d", `M${x(e)} 189V${y(stress)}H51`);
        el("stressDot").setAttribute("cx", x(e));
        el("stressDot").setAttribute("cy", y(stress));
        el("strainLabel").textContent = `${strain.value}%`;
        strain.style.setProperty("--portion", `${100 * e / xmax}%`);
        el("stressEstimate").textContent = `${stress.toFixed(3)} MPa`;
    }

    function drawLoadAxes(x, y, xmax, ymax) {
        const guides = [0, 0.25, 0.5, 0.75, 1].map(f => {
            const v = f * ymax;
            return `<path class="guide" d="M51 ${y(v)}H452"/>
                <text x="42" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(2)}</text>
                <text x="${x(f * xmax)}" y="209" text-anchor="middle">${+(100 * f * xmax).toFixed(2)}%</text>`;
        }).join("");
        const points = [[sample.midStrain, sample.maxStress / 2], [xmax, sample.maxStress]];
        let line = "";
        if (model) {
            const path = Array.from({ length: 101 }, (_, i) => {
                const v = xmax * (i / 100);
                return `${i ? "L" : "M"}${x(v).toFixed(2)} ${y(model.stress(v)).toFixed(2)}`;
            }).join("");
            line = `<path class="fit" d="${path}"/>
                <path class="cursor" id="stressCursor"/>
                <circle class="cursor-dot" id="stressDot" r="4.6"/>`;
        }
        el("stressPlot").innerHTML = `<text x="6" y="17">Stress (MPa)</text>${guides}${line}` +
            points.map(([v, stress]) =>
                `<circle class="measurement" cx="${x(v)}" cy="${y(stress)}" r="5"><title>${percent(v)} strain, ${stress} MPa</title></circle>`).join("");
    }

    function drawAges() {
        // Place markers at the measured ages, including repeated ages. Keyboard
        // and select access remain available for overlapping observations.
        const chart = el("agePlot");
        chart.innerHTML = `<svg class="data-plot" viewBox="0 0 480 220" aria-hidden="true">
            <text x="5" y="16">Linear modulus (MPa)</text>
            ${[0, 10, 20, 30, 40, 50].map(v => `<path class="guide" d="M38 ${188 - 3.2 * v}H454"/>
                <text x="29" y="${192 - 3.2 * v}" text-anchor="end">${v}</text>`).join("")}
            ${[60, 65, 70, 75, 80, 85, 90, 95].map(a => `<text text-anchor="middle" x="${38 + (a - 60) * 11.85}" y="209">${a}</text>`).join("")}
            </svg>`;
        for (const s of samples) {
            const button = document.createElement("button");
            button.style.left = `${(38 + (s.age - 60) * 11.85) / 4.8}%`;
            button.style.top = `${(188 - 3.2 * s.e2) / 2.2}%`;
            button.dataset.id = s.id;
            button.title = `${s.id}, age ${s.age}: ${s.e2} MPa`;
            button.setAttribute("aria-label", button.title);
            button.onclick = () => { pause(); selector.value = s.id; choose(); };
            chart.append(button);
        }
    }

    function drawAlignment() {
        series = Collagen.alignment(s22Angles, widthModel.value);
        const x = row => 49 + 1340 * (row.strain - 0.1);
        const y = value => 156 - 415 * (value - 0.3);
        const grid = [0.3, 0.4, 0.5, 0.6].map(v =>
            `<path class="guide" d="M49 ${y(v)}H451"/><text x="40" y="${y(v) + 4}" text-anchor="end">${Math.round(100 * v)}%</text>`
        ).join("");
        const points = series.map(row => `<text x="${x(row)}" y="176" text-anchor="middle">${Math.round(100 * row.strain)}%</text>
            <circle class="measurement" cx="${x(row)}" cy="${y(row.observed)}" r="5"><title>Digitized: ${percent(row.observed)}</title></circle>
            <rect class="estimate" x="${x(row) - 3}" y="${y(row.predicted) - 3}" width="6" height="6"><title>Model: ${percent(row.predicted)}</title></rect>`
        ).join("");
        const line = Array.from({ length: 31 }, (_, i) => {
            const strain = (10 + i) / 100;
            return `${x({ strain })},${y(Collagen.deformation(s22Angles[10], strain, widthModel.value).predicted)}`;
        }).join(" ");
        el("anglePlot").innerHTML = `<text x="6" y="15">Within 30&deg; of pull vs. strain</text>${grid}
            <path class="cursor" id="liveCursor" d="M0 24V156"/><polyline class="fit" points="${line}"/>${points}
            <circle id="liveMark" r="6" class="estimate" stroke="white"/>`;
        drawFrame(scrub.valueAsNumber);
    }

    function drawFrame(value) {
        const e = value / 100;
        const result = Collagen.deformation(s22Angles[10], e, widthModel.value);
        const nearest = series.reduce((a, b) => Math.abs(e - a.strain) <= Math.abs(e - b.strain) ? a : b);
        const stop = Math.round(100 * nearest.strain);
        if (stop !== frameStrain) {
            frameStrain = stop;
            for (const image of el("loadFrames").querySelectorAll("img")) image.hidden = Number(image.dataset.strain) !== stop;
            el("frameIndex").textContent = `~${s22Orientation.find(([v]) => v === stop)[1].toFixed(2)}`;
            el("imageStrain").textContent = stop + "%";
        }
        for (const b of el("strainSteps").querySelectorAll("button")) {
            b.setAttribute("aria-pressed", Number(b.dataset.strain) === value);
        }
        el("liveStrain").textContent = percent(e);
        el("deformTile").style.transform = `scale(${result.axial},${result.lateral})`;
        const position = 49 + 1340 * (e - 0.1);
        el("liveCursor").setAttribute("transform", `translate(${position} 0)`);
        el("liveMark").setAttribute("cx", position);
        el("liveMark").setAttribute("cy", 156 - 415 * (result.predicted - 0.3));
        scrub.style.setProperty("--portion", `${(value - 10) * 100 / 30}%`);
        el("alignmentFinding").textContent = value === 10
            ? `At 10% strain, about ${percent(nearest.observed)} of the signal is within 30\u00b0 of the pull. This is the starting distribution, not a prediction.`
            : `At ${percent(e)} strain the model predicts ${percent(result.predicted)} within 30\u00b0 of the pull. ` +
              `${value === stop ? "Measured" : "Nearest measurement"} at ${stop}% strain: ~${percent(nearest.observed)}.`;
    }

    function showFrame(value) {
        scrub.value = value;
        drawFrame(scrub.valueAsNumber);
        if (sample?.id !== "S22") {
            selector.value = "S22";
            choose(scrub.valueAsNumber);
        } else {
            strain.value = scrub.value;
            drawLoad();
        }
    }

    function pause() {
        cancelAnimationFrame(animation);
        animation = null;
        el("stretchPlay").setAttribute("aria-label", "Play stretch");
        el("stretchPlay").querySelector("use").setAttribute("href", "#play");
    }
    function play() {
        pause();
        if (scrub.valueAsNumber >= 40) showFrame(10);
        const start = scrub.valueAsNumber;
        const since = performance.now();
        el("stretchPlay").setAttribute("aria-label", "Pause stretch");
        el("stretchPlay").querySelector("use").setAttribute("href", "#pause");
        function tick(time) {
            const v = Math.min(40, start + Math.max(0, time - since) / 330);
            if (Math.round(v * 10) !== Math.round(scrub.valueAsNumber * 10)) showFrame(v);
            if (v < 40) animation = requestAnimationFrame(tick);
            else pause();
        }
        animation = requestAnimationFrame(tick);
    }
    el("stretchPlay").onclick = () => animation ? pause() : play();
    el("jumpStretch").onclick = () => {
        document.querySelector(".stretch-study").scrollIntoView({ block: "center" });
        showFrame(10);
        play();
    };
    el("deformTile").querySelector("img").src = el("loadFrames").querySelector("img").src;
    widthModel.onchange = drawAlignment;
    for (const b of el("strainSteps").querySelectorAll("button")) b.onclick = () => {
        pause();
        showFrame(Number(b.dataset.strain));
    };
    scrub.oninput = () => { pause(); showFrame(scrub.valueAsNumber); };
    const chart = el("anglePlot");
    function seek(event) {
        const x = new DOMPoint(event.clientX, event.clientY).matrixTransform(chart.getScreenCTM().inverse()).x;
        showFrame(10 + 30 * Math.max(0, Math.min(1, (x - 49) / 402)));
    }
    chart.onpointerdown = event => {
        pause();
        chart.setPointerCapture(event.pointerId);
        seek(event);
    };
    chart.onpointermove = event => { if (chart.hasPointerCapture(event.pointerId)) seek(event); };
    document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
    for (const row of samples) selector.add(new Option(`${row.id}  /  age ${row.age}`, row.id));
    selector.onchange = () => { pause(); choose(); };
    strain.oninput = () => {
        pause();
        drawLoad();
        if (sample.id === "S22" && strain.valueAsNumber >= 10 && strain.valueAsNumber <= 40) {
            scrub.value = strain.value;
            drawFrame(scrub.valueAsNumber);
        }
    };
    el("fitValidation").textContent = `Across ${validation.count} samples with both moduli, the model misses the measured half-stress strain by ${(validation.mae * 100).toFixed(1)} percentage points on average (absolute error). The midpoint was not used to fit the curve.`;
    microscopy("afm");
    drawGroups();
    drawAges();
    drawAlignment();
    showFrame(30);

    function exportRows() {
        const rows = [];
        const base = {
            study: "", type: "", sample: "", age_years: null, group: "", layer: "", roughness_nm_approx: null,
            e1_MPa: null, e2_MPa: null, max_stress_MPa: null, max_strain: null, half_strain: null,
            collagen_density: null, fiber_thickness_um: null, thickness_SE_um: null, orientation_3d: null,
            main_angle_deg: null, strain: null, orientation_3d_approx: null, modeled_half_strain: null, modeled_stress_MPa: null,
            stiffness_mN_per_nm: null, stiffness_SEM: null, hardness_GPa: null, hardness_SEM: null,
            within_30deg_approx: null, width_model: "", modeled_within_30deg: null,
        };
        for (const [layer, groups] of Object.entries(roughness)) {
            groups.forEach((group, i) => group.forEach(v => rows.push({ ...base, study: "10.1371/journal.pone.0292791",
                type: "Fig1F_digitized", group: i ? "older" : "younger", layer, roughness_nm_approx: v })));
        }
        for (const b of bundles) rows.push({
            ...base, study: "10.1371/journal.pone.0292791", type: "Fig2_results_text",
            layer: "reticular", group: b.group, stiffness_mN_per_nm: b.stiffness,
            stiffness_SEM: b.stiffnessSEM, hardness_GPa: b.hardness, hardness_SEM: b.hardnessSEM,
        });
        base.study = "10.1007/s10237-023-01813-3";
        for (const s of samples) rows.push({
            ...base, type: "Table_S1", sample: s.id, age_years: s.age, e1_MPa: s.e1, e2_MPa: s.e2,
            max_stress_MPa: s.maxStress, max_strain: s.maxStrain, half_strain: s.midStrain,
            collagen_density: s.density, fiber_thickness_um: s.thickness, thickness_SE_um: s.thicknessSE,
            orientation_3d: s.orientation, main_angle_deg: s.angle, modeled_half_strain: Collagen.fit(s)?.halfStrain,
        });
        for (const [v, oi] of s22Orientation) rows.push({ ...base, type: "Fig6D_digitized",
            sample: "S22", strain: v / 100, orientation_3d_approx: oi });
        const width = el("widthModel").value;
        for (const point of Collagen.alignment(s22Angles, width)) rows.push({
            ...base, type: "Fig6B_alignment", sample: "S22", strain: point.strain,
            within_30deg_approx: point.observed, width_model: width, modeled_within_30deg: point.predicted,
        });
        if (model) {
            for (let i = 0; i <= Math.round(100 * sample.maxStrain); i++) rows.push({
                ...base, type: "model", sample: sample.id, strain: i / 100, modeled_stress_MPa: model.stress(i / 100),
            });
        }
        return rows;
    }
    return { exportRows, pause };
}
