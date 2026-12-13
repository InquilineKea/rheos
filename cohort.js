"use strict";

function createCohortView(getFluid) {
    const el = id => document.getElementById(id);
    const pct = value => (100 * value).toFixed(1) + "%";
    const count = value => Math.round(value * 100000).toLocaleString("en-US");
    const years = value => value.toFixed(2);
    const controls = {
        start: ["Starting age", 40, 89, 1],
        effect: ["Reduction", 0, 100, 5],
        matrixShare: ["Matrix share of slowing", 0, 100, 5],
        halfLife: ["Repair half-life", 1, 30, 1],
        mortalityShare: ["Mortality link", 0, 100, 5],
    };
    const descriptions = {
        slow: ["Slower accumulation", "Reduce future buildup of matrix crosslinks and feedback loss. Existing damage stays."],
        matrix: ["Crosslinks removed", "Remove part of the accumulated matrix burden once. The benefit fades as crosslinks return."],
        feedback: ["Lost feedback restored", "Restore a fraction of lost feedback once. Matrix damage stays and the repair gradually fades."],
        noise: ["Noise power reduction", "Reduce random stress inputs without changing the rate of recovery from each shock."],
        none: ["Reduction", "Control: no repair, no change in damage accumulation and no change in stress inputs."],
    };
    const signals = {
        survival: [r => [r.survival, r.scenarioSurvival], pct, 1, "Survival"],
        death: [r => [r.q, r.scenarioQ], v => (100 * v).toFixed(2) + "%", 0.16, "Annual risk"],
        tau: [r => [r.base.tau, r.scenario.tau], v => v.toFixed(2) + " wk", 8, "Recovery time"],
        rms: [r => [r.base.rms, r.scenario.rms], v => v.toFixed(2), 2, "RMS deviation"],
    };
    let result, generation = 0, noiseSeed = 42, previousLink = 25;
    const selected = () => result.rows[el("inspectAge").valueAsNumber - 40];
    for (const [key, [label, min, max, step]] of Object.entries(controls)) {
        el("lifeSliders").insertAdjacentHTML("beforeend", `
            <div class="slider">
                <div class="between"><label for="life-${key}">${label}</label><output for="life-${key}" id="read-${key}"></output></div>
                <input type="range" id="life-${key}" min="${min}" max="${max}" step="${step}">
            </div>`);
        el("life-" + key).oninput = calculate;
    }

    function fill(input) {
        const fraction = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min));
        input.style.setProperty("--portion", fraction * 100 + "%");
    }

    function calculate() {
        const intervention = el("intervention").value;
        const options = { population: el("population").value, intervention };
        const pulse = intervention === "matrix" || intervention === "feedback";
        el("scenarioDescription").textContent = descriptions[intervention][1];
        el("life-effect").parentElement.querySelector("label").textContent = descriptions[intervention][0];
        for (const key of Object.keys(controls)) {
            const input = el("life-" + key);
            const percentage = controls[key][2] === 100;
            options[key] = input.valueAsNumber / (percentage ? 100 : 1);
            el("read-" + key).textContent = input.value + (percentage ? "%" : " yr");
            input.parentElement.hidden = intervention === "none" || (!pulse && (key === "matrixShare" || key === "halfLife"));
            fill(input);
        }
        result = Longevity.simulate(options);
        const { rows, years: expected, scenarioYears } = result;
        const at90 = rows[50];
        el("sourceTable").href = result.table.source;
        el("outcomes").innerHTML = [
            ["Mean age at death", years(expected + 40), years(scenarioYears + 40)],
            ["Survival to 90", pct(at90.survival), pct(at90.scenarioSurvival)],
            ["Modeled years gained", null, "+" + years(scenarioYears - expected)],
        ].map(([name, base, scenario]) =>
            `<div>${name}<strong>${base == null ? "" : `<span>${base}</span> &rarr; `}${scenario}</strong></div>`).join("");
        const link = Math.round(options.mortalityShare * 100);
        if (link) previousLink = link;
        el("unlink").textContent = link ? "Test zero mortality link" : `Restore ${previousLink}% link`;
        el("linkExplanation").textContent = link
            ? `Assume ${link}% of mortality hazard tracks physiological variance before 90. With no link, the lifespan gain is zero.`
            : "The death rates now come entirely from the life table. Recovery can change without changing lifespan.";
        inspect();
    }

    function plot(canvas, series, { start, min, max, marker, intervention, tick, dark }) {
        const width = canvas.clientWidth, height = canvas.clientHeight;
        if (!width || !height) return;
        const ratio = devicePixelRatio;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        const ctx = canvas.getContext("2d");
        ctx.scale(ratio, ratio);
        const left = 48, right = width - 18, bottom = height - 28, top = 22;
        const length = series[0].values.length - 1;
        const x = i => left + (right - left) * (i - start) / length;
        const y = v => bottom - (bottom - top) * (v - min) / (max - min);
        const ink = dark ? "#c0d7dc" : "#5e7179";
        ctx.font = "500 11px Plex, monospace";
        ctx.textAlign = "right";
        for (let j = 0; j <= 4; j++) {
            const value = min + j * (max - min) / 4;
            ctx.fillStyle = dark ? "#d2e8f024" : "#dfe8eb";
            ctx.fillRect(left, y(value), right - left, 1);
            ctx.fillStyle = ink;
            ctx.fillText(tick(value), left - 8, y(value) + 4);
        }
        ctx.textAlign = "center";
        const stride = dark ? 10 : width < 360 ? 6 : 4;
        for (let i = start; i <= start + length; i += stride) {
            ctx.fillText(dark ? String(i) : i + "w", x(i), bottom + 20);
        }
        if (intervention != null) {
            const px = x(intervention);
            ctx.fillStyle = "#46e9c50b";
            ctx.fillRect(px, top, right - px, bottom - top);
            ctx.fillStyle = "#8fb4bf";
            for (let j = top; j < bottom; j += 6) ctx.fillRect(px, j, 1, 3);
            ctx.fillText(`Start ${intervention}`, Math.max(left + 18, Math.min(right - 28, px)), 12);
        }
        if (marker != null) {
            ctx.fillStyle = "#c4e6ec85";
            ctx.fillRect(x(marker), top, 1, bottom - top);
        }
        for (const { values, color, dash } of series) {
            ctx.beginPath();
            values.forEach((v, i) => ctx.lineTo(x(start + i), y(v)));
            ctx.lineJoin = "round";
            ctx.lineWidth = dash ? 2 : 2.8;
            ctx.strokeStyle = color;
            ctx.setLineDash(dash || []);
            ctx.stroke();
            if (marker != null) {
                const v = values[marker - start];
                ctx.beginPath();
                ctx.arc(x(marker), y(v), 4, 0, 2 * Math.PI);
                ctx.fillStyle = color;
                ctx.fill();
            }
        }
    }

    function drawLife() {
        const row = selected(), signal = el("lifeSignal").value;
        const [read, format, max, label] = signals[signal];
        const data = result.rows.slice(0, 51).map(read);
        const [base, scenario] = read(row);
        el("baseLegend").textContent = ["survival", "death"].includes(signal) ? "CDC baseline" : "Model baseline";
        el("readings").innerHTML = `<b>${label} at ${row.age}</b><span>${format(base)} &rarr; ${format(scenario)}</span>` +
            (signal === "survival" ? `<small>${count(base)} &rarr; ${count(scenario)} survivors</small>` : "");
        plot(el("cohortPlot"), [
            { values: data.map(pair => pair[1]), color: "#57ebcf" },
            { values: data.map(pair => pair[0]), color: "#ffbf79", dash: [6, 4] },
        ], {
            start: 40, min: 0, max, marker: row.age, dark: true,
            intervention: result.options.intervention === "none" ? null : result.options.start,
            tick: max <= 1 ? v => Math.round(100 * v) + "%" : v => String(v),
        });
    }

    function drawChallenge() {
        const row = selected();
        const noisy = el("challengeMode").value === "shocked";
        const data = Longevity.challenge(row, noiseSeed);
        const reference = Longevity.challenge(result.rows[0], noiseSeed);
        const key = noisy ? "shocked" : "response";
        const series = [
            { values: reference.map(r => r.base[key]), color: "#8998ab", dash: [2, 4] },
            { values: data.map(r => r.scenario[key]), color: "#008578" },
            { values: data.map(r => r.base[key]), color: "#cf702f", dash: [6, 4] },
        ];
        const values = series.flatMap(s => s.values);
        el("challengeTitle").textContent = noisy ? `Deviation \u00b7 seed ${noiseSeed}` : "Stress remaining";
        el("newShock").hidden = !noisy;
        el("shockAge").textContent = `Age ${row.age}`;
        plot(el("challengePlot"), series, {
            start: 0, min: noisy ? Math.floor(Math.min(0, ...values)) : 0,
            max: noisy ? Math.ceil(Math.max(...values)) : 1,
            tick: noisy ? value => value.toFixed(1) : value => Math.round(value * 100) + "%",
        });
    }

    function inspect() {
        const row = selected();
        el("atAge").textContent = row.age;
        fill(el("inspectAge"));
        drawLife();
        drawChallenge();
        const metrics = [
            ["Recovery time", p => p.tau.toFixed(1) + " wk"],
            ["90% recovered in", p => p.weeks90.toFixed(1) + " wk"],
            ["Recovered at week 4", p => pct(p.recovery4)],
            ["Fluctuation RMS", p => p.rms.toFixed(2)],
        ];
        el("responseTable").innerHTML = `<thead><tr><th>Measure</th><th>Age 40</th><th>Age ${row.age}</th><th>Scenario</th></tr></thead>` +
            "<tbody>" + metrics.map(([label, format]) => `<tr><td>${label}</td>` +
            [result.rows[0].base, row.base, row.scenario].map(p => `<td>${format(p)}</td>`).join("") + "</tr>").join("") + "</tbody>";
        el("counterhypothesis").textContent = row.age === 40
            ? "Age 40 is the reference. Select a later birthday above to see the effect of slower recovery."
            : `At ${row.age}, baseline fluctuations are ${Math.round((row.base.rms - 1) * 100)}% larger than at 40, yet recovery takes ${(row.base.tau / 2).toFixed(1)} times as long. This follows from the assumed dynamics, not a survival measurement.`;
        generation++;
        el("bridgeRun").disabled = false;
        el("bridgeRun").querySelector("span").textContent = "Run matched 3D test";
        el("bridgeResult").hidden = true;
        el("bridgeExplain").textContent = `Compare an age-40 reference with the age-${row.age} baseline and scenario in a 3D fluid. Its crosslinks, feedback and noise reflect the selected damage states. Its motion is not used to predict lifespan.`;
    }

    async function bridge() {
        const stamp = ++generation;
        const row = selected(), button = el("bridgeRun");
        const solver = getFluid();
        const states = [result.rows[0].base, row.base, row.scenario];
        const names = ["Age 40", `Age ${row.age}`, "Scenario"];
        const arms = states.map((p, i) => Longevity.fluidArm(names[i], p, solver.presets.balanced));
        const tests = [], examples = [];
        arms.forEach(arm => {
            arm.capture = (state, p) => examples.push({ state, p });
        });
        button.disabled = true;
        try {
            for (let seed = 42; seed < 46; seed++) {
                button.querySelector("span").textContent = `Testing seed ${seed - 41} of 4`;
                const stages = solver.trialStages(seed, {}, arms);
                let step;
                do {
                    await new Promise(resolve => setTimeout(resolve, 0));
                    if (generation !== stamp || el("longevity").hidden) return;
                    step = stages.next();
                } while (!step.done);
                tests.push(step.value);
                if (seed === 42) arms.forEach(arm => { delete arm.capture; });
            }
            const metrics = [
                ["RMS activity", "activity"], ["Goal response", "switchGain"], ["Recovery", "recovery"],
                ["Control", "control"], ["Dimension", "dimension"], ["Passive entropy rate", "entropy"],
            ];
            const mean = (i, key) => tests.reduce((sum, test) => sum + test[i][key], 0) / tests.length;
            el("bridgeTable").innerHTML = "<thead><tr><th>State</th>" + metrics.map(([label]) => `<th>${label}</th>`).join("") +
                "</tr></thead><tbody>" + names.map((name, i) => `<tr><td>${name}</td>` + metrics.map(([, key]) => {
                    const value = mean(i, key);
                    return `<td>${["switchGain", "recovery"].includes(key) ? pct(value) : value.toFixed(3)}</td>`;
                }).join("") + "</tr>").join("") + "</tbody>";
            const hits = tests.filter(([young, old]) => old.activity > young.activity && old.switchGain < young.switchGain).length;
            el("bridgeFinding").textContent = `${hits} of 4 trials at age ${row.age} had more activity but less ability to follow a new goal than at 40. Table: means for seeds 42 to 45.`;
            el("bridgeResult").hidden = false;
            el("snapshots").innerHTML = names.map(name =>
                `<figure><figcaption>${name}</figcaption><canvas aria-label="${name} simulated flow"></canvas></figure>`).join("");
            el("snapshots").querySelectorAll("canvas").forEach((canvas, i) => {
                // Use a separate but identical tracer seed for each picture.
                const tracer = new solver.State(42);
                const view = new VolumeView(canvas, solver, () => tracer.random());
                view.sample(examples[i].state, examples[i].p);
                view.draw(0, true);
            });
        } finally {
            if (generation === stamp) {
                button.disabled = false;
                button.querySelector("span").textContent = "Run matched 3D test";
            }
        }
    }

    function exportRows() {
        return result.rows.map(r => ({
            ...result.options, age: r.age, baseline_q: r.q, scenario_q: r.scenarioQ,
            baseline_survival: r.survival, scenario_survival: r.scenarioSurvival,
            hazard_ratio: r.ratio, baseline_years_at_40: result.years, scenario_years_at_40: result.scenarioYears,
            ...Object.fromEntries(["base", "scenario"].flatMap(arm =>
                Object.entries(r[arm]).map(([key, v]) => [`${arm}_${key}`, r.age <= 90 ? v : null]))),
            source: result.table.source,
        }));
    }

    function reset() {
        const defaults = Longevity.defaults;
        el("population").value = defaults.population;
        el("intervention").value = defaults.intervention;
        el("lifeSignal").value = "survival";
        el("inspectAge").value = 75;
        el("challengeMode").value = "response";
        noiseSeed = 42;
        for (const key of Object.keys(controls)) el("life-" + key).value = defaults[key] * (controls[key][2] === 100 ? 100 : 1);
        calculate();
    }

    el("resetLife").onclick = reset;
    el("population").onchange = el("intervention").onchange = calculate;
    el("lifeSignal").onchange = drawLife;
    el("inspectAge").oninput = inspect;
    el("challengeMode").onchange = drawChallenge;
    el("newShock").onclick = () => { noiseSeed++; drawChallenge(); };
    el("bridgeRun").onclick = bridge;
    el("unlink").onclick = () => {
        const link = el("life-mortalityShare");
        link.value = link.valueAsNumber ? 0 : previousLink;
        calculate();
    };
    el("cohortPlot").onclick = event => {
        const f = (event.offsetX - 48) / (event.currentTarget.clientWidth - 66);
        el("inspectAge").value = Math.round(40 + 50 * f);
        inspect();
    };
    reset();
    const sizing = new ResizeObserver(entries => {
        for (const { target } of entries) {
            if (target.clientWidth) (target.id === "cohortPlot" ? drawLife : drawChallenge)();
        }
    });
    sizing.observe(el("cohortPlot"));
    sizing.observe(el("challengePlot"));
    return { exportRows, redraw() { drawLife(); drawChallenge(); } };
}
