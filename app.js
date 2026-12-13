"use strict";

const $ = id => document.getElementById(id);
const planar = new FieldView($("field"));
const sessions = new Map();
let volume, field = planar, model = Fluid;

// A 2D launch must not depend on constructing either the 3D solver or its renderer.
function loadVolume() {
    if (!volume) volume = new VolumeView($("field"), createFluid(3));
    return volume;
}

function showIssue(message) {
    $("startup").querySelector("span").textContent = message;
    $("startup").hidden = false;
}

window.addEventListener("error", () => {
    showIssue("Rheos stopped unexpectedly. Reload the page or try the 2D version.");
});
const profiles = {
    balanced: "Balanced aging", rigid: "Rigid network", noisy: "Noise-sensitive",
    noiseOnly: "Noise only", stable: "No aging",
};
const knobs = {
    links: ["Crosslink buildup", "Raises network modulus and viscous resistance."],
    feedback: ["Feedback decline", "Reduces the corrective force toward the goal pattern."],
    memory: ["Relaxation slowing", "Lengthens the time before elastic strain decays."],
    loss: ["Mode restriction", "Preferentially suppresses short wavelengths."],
    noise: ["Noise sensitivity", "Amplifies external colored forcing."],
    drive: ["Active drive", "Scales the phase-independent active pump at all ages."],
};
const signals = {
    activity: ["Dynamic activity", "#008c80", "RMS velocity fluctuation around the window mean. This measures spontaneous motion only in a disturbance-free, stationary window."],
    alignment: ["Goal alignment", "#4578ce", "Cosine similarity to the target flow. Perfect alignment is 100%; reversed circulation is negative."],
    entropy: ["Entropy production", "#d87736", "Instantaneous passive losses divided by temperature (T = 1). Includes fluid friction and strain relaxation, not the total entropy budget of the active machinery."],
    dimension: ["Effective dimension", "#8b68bb", "Participation ratio of the centered velocity covariance: squared trace divided by the sum of squared eigenvalues. This is observed variability, not the number of controllable directions."],
    correlation: ["Autocorrelation time", "#4578ce", "First 1/e crossing of the centered velocity autocorrelation, interpolated within half the window. A dash means the crossing was not resolved."],
    gap: ["Spectral gap", "#8b68bb", "Slowest decay rate of the velocity–memory blocks with feedback active and the pump, noise and advection replayed. Smaller means slower relaxation of this probe."],
    control: ["Controllability", "#008c80", "Mean per-mode velocity response energy to independent target commands over two time units. Computed from a linear response Gramian, not inferred from noise."],
    recovery: ["Functional recovery", "#d87736", "Fraction of the initial velocity difference closed versus an unperturbed twin. Tracked for four time units after a pulse, then held. Negative means the difference grew beyond the original impulse."],
    expense: ["Input power", "#d87736", "Sum of positive modal work rates from drive, controller and external noise. Negative work is not credited back."],
    spent: ["Energy expenditure", "#d87736", "Cumulative positive input work since warm-up began. Does not charge for parameter changes or externally applied vortex impulses."],
    energy: ["Stored energy", "#4578ce", "Kinetic plus elastic energy per unit mass. The CSV also contains signed work, integrated dissipation and their balance residual."],
    order: ["Band organization", "#008c80", "Share of kinetic energy weighted by the active band. Unlike goal alignment, this is insensitive to phase."],
    error: ["Target error", "#4578ce", "RMS velocity mismatch from the unit target. Unlike alignment, this penalizes changes in speed too."],
    tau: ["Relaxation time", "#8b68bb", "Time constant for the elastic memory to decay in the absence of flow."],
    speed: ["RMS speed", "#008c80", "Spatial root-mean-square speed, including steady circulation."],
};
const percentage = key => ["alignment", "order", "recovery", "switchGain"].includes(key);
const format = (key, value) => {
    if (value == null) return "\u2014";
    if (percentage(key)) return (100 * value).toFixed(1) + "%";
    return value.toFixed(key === "dimension" || key === "tau" || key === "spent" ? 2 : 3);
};
const options = object => Object.entries(object)
    .map(([key, label]) => `<option value="${key}">${label}</option>`).join("");
$("profile").innerHTML = options(profiles) + '<option value="custom" disabled>Custom profile</option>';
$("experimentProfile").innerHTML = options({ ...profiles, current: "Current simulator settings" });
$("experimentProfile").value = "noisy";

let settings = { ...Fluid.presets.balanced };
let run, running = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let records = [], events = [], trials = [];
let page = "collagen", elapsed = 0, last = performance.now(), hover = null;
let noticeTimer, frame;
const sampleHistory = () => records.slice(-601);

function fillRange(input) {
    input.style.setProperty("--portion", `${100 * input.valueAsNumber / Number(input.max)}%`);
}

function updateParameters() {
    for (const key of Object.keys(knobs)) {
        $(key).value = Math.round(settings[key] * 100);
        fillRange($(key));
        $(key + "Value").textContent = key === "drive" ? settings[key].toFixed(2) + "\u00d7" : $(key).value + "%";
    }
}

for (const [key, [name, hint]] of Object.entries(knobs)) {
    $("sliders").insertAdjacentHTML("beforeend", `
        <div class="slider" title="${hint}">
            <div class="between"><label for="${key}">${name}</label><output for="${key}" id="${key}Value"></output></div>
            <input type="range" id="${key}" min="0" max="${key === "drive" ? 160 : 100}">
        </div>`);
    $(key).oninput = () => {
        settings[key] = $(key).valueAsNumber / 100;
        $("profile").value = "custom";
        configure(run.p.age);
    };
}

for (const [key, [name, color, description]] of Object.entries(signals)) {
    $("definitions").insertAdjacentHTML("beforeend", `<dt>${name}</dt><dd>${description}</dd>`);
    $("signal").add(new Option(name, key));
    if ($("metrics").childElementCount >= 8) continue;
    const tile = document.createElement("button");
    tile.className = "panel metric";
    tile.dataset.key = key;
    tile.style.setProperty("--color", color);
    tile.title = `${description} Click to inspect history.`;
    tile.innerHTML = `<span class="between">${name}<svg><use href="#info"/></svg></span>
        <span class="metric-data"><strong></strong><canvas aria-hidden="true"></canvas></span>`;
    if (key === "recovery") {
        tile.lastElementChild.insertAdjacentHTML("beforeend", "<small>Perturb to test</small>");
    }
    tile.onclick = () => {
        $("signal").value = key;
        drawGraph();
        $("graph").closest("section").scrollIntoView({ block: "nearest" });
    };
    $("metrics").append(tile);
}

function record(event = "") {
    const row = { ...run.read(), event };
    const previous = records.at(-1);
    if (previous?.time === row.time) {
        row.event = [previous.event, event].filter(Boolean).join("; ");
        records.pop();
    }
    records.push(row);
    if (/^(pulse|rejuvenate)/.test(event)) events.push({ time: row.time, event });
}

function restart() {
    records = [];
    events = [];
    elapsed = 0;
    run = new model.Run(42, settings);
    run.steps = -240;
    while (run.steps < 0) {
        run.advance();
        if (run.steps >= -120) record();
    }
    $("probe").hidden = true;
    updateParameters();
    render(true);
    last = performance.now();
}

function configure(age, event = "settings") {
    run.configure(age, settings);
    updateParameters();
    record(event);
    render();
}

function notify(message, duration) {
    clearTimeout(noticeTimer);
    $("probe").textContent = message;
    $("probe").hidden = false;
    if (duration) noticeTimer = setTimeout(() => { $("probe").hidden = true; }, duration);
}

function perturb(...point) {
    run.perturb(...point);
    if (field === volume) volume.marker = point;
    record("pulse " + point.map(x => x.toFixed(5)).join(" "));
    render(true);
}

function setPlayback(value) {
    running = value;
    $("status").textContent = running ? "Running" : "Paused";
    $("status").classList.toggle("paused", !running);
    $("playback").querySelector("use").setAttribute("href", running ? "#pause" : "#play");
    $("playback").querySelector("span").textContent = running ? "Pause" : "Play";
}

$("playback").onclick = () => setPlayback(!running);
$("restart").onclick = restart;
$("perturb").onclick = () => {
    if (field === volume) perturb(...volume.pick(0.5, 0.5, $("depth").valueAsNumber / 100));
    else perturb(Fluid.TAU, Math.PI);
};
$("field").onclick = event => {
    if (field === volume) return;
    const rect = $("field").getBoundingClientRect();
    perturb(2 * Fluid.TAU * (event.clientX - rect.left) / rect.width,
        Fluid.TAU * (event.clientY - rect.top) / rect.height);
};
$("rejuvenate").onclick = () => {
    configure(run.p.age * 0.4, "rejuvenate");
    notify(`Rejuvenated \u00b7 age ${$("ageValue").textContent}`, 1800);
};
$("age").oninput = () => {
    $("auto").checked = false;
    configure($("age").valueAsNumber / 100, "age");
};
$("profile").onchange = () => {
    settings = { ...Fluid.presets[$("profile").value] };
    configure(run.p.age);
};
function setView() {
    field.mode = $("view").value;
    const scales = field === volume ? {
        flow: ["Vorticity Z", "\u22122.5", "+2.5"], curl: ["Vorticity", "0", "4"],
        speed: ["Speed", "0", "2.5"], stress: ["Stress", "0", "0.2"],
    } : {
        flow: ["Vorticity", "\u22124", "+4"], curl: ["Vorticity", "\u22124", "+4"],
        speed: ["Speed", "0", "3"], stress: ["Stress", "\u22120.3", "+0.3"],
    };
    const [name, lo, hi] = scales[field.mode];
    $("quantity").textContent = name;
    $("min").textContent = lo;
    $("max").textContent = hi;
}
$("view").onchange = () => {
    setView();
    render(field === planar);
};

function switchModel(next) {
    if (run && model === next) return;
    if (run) {
        sessions.set(model, {
            run, records, events, elapsed, settings, profile: $("profile").value, auto: $("auto").checked,
        });
    }
    model = next;
    field = next === Fluid ? planar : volume;
    document.body.dataset.dimension = String(model.dimensions);
    $("use3D").setAttribute("aria-pressed", field === volume);
    $("use2D").setAttribute("aria-pressed", field === planar);
    $("field").setAttribute("aria-label", field === volume
        ? "Fluid volume. Drag or use arrows to orbit, plus and minus to zoom. Click to inject a vortex."
        : "Periodic fluid field. Click to inject a vortex.");
    $("trialDimension").textContent = `${model.dimensions}D`;
    $("modelSize").textContent = `Dimensionless model \u00b7 ${model.M} real modes`;
    $("probe").hidden = true;
    setView();
    const saved = sessions.get(model);
    if (saved) {
        ({ run, records, events, elapsed, settings } = saved);
        $("profile").value = saved.profile;
        $("auto").checked = saved.auto;
        updateParameters();
        render(true);
    } else {
        settings = { ...settings };
        restart();
    }
    $("startup").hidden = true;
    last = performance.now();
}

function openVolume() {
    try {
        switchModel(loadVolume().model);
    } catch (error) {
        console.error("Could not start the 3D view:", error);
        switchModel(Fluid);
        showIssue("The 3D view could not start. The 2D simulator is available instead.");
    }
}
$("use2D").onclick = () => switchModel(Fluid);
$("use3D").onclick = openVolume;
$("depth").oninput = () => {
    fillRange($("depth"));
    $("depthValue").textContent = $("depth").value + "%";
};
$("homeCamera").onclick = () => { volume.resetCamera(); volume.draw(0); };

const pointers = new Map();
let moved = false;
function orbit(dx, dy, zoom = 1) {
    volume.yaw += dx;
    volume.pitch = Math.max(-1.5, Math.min(1.5, volume.pitch + dy));
    volume.zoom = Math.max(0.55, Math.min(3.5, volume.zoom * zoom));
    volume.draw(0);
}
$("field").onpointerdown = event => {
    if (field !== volume || event.button !== 0) return;
    $("field").setPointerCapture(event.pointerId);
    moved = pointers.size > 0;
    pointers.set(event.pointerId, event);
};
$("field").onpointermove = event => {
    const prev = pointers.get(event.pointerId);
    if (!prev || field !== volume) return;
    const dx = event.clientX - prev.clientX, dy = event.clientY - prev.clientY;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    pointers.set(event.pointerId, event);
    if (pointers.size === 1) orbit(-dx * 0.008, dy * 0.008);
    else {
        const other = [...pointers.values()].find(p => p.pointerId !== event.pointerId);
        const span = p => Math.max(1, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
        orbit(0, 0, span(event) / span(prev));
    }
};
$("field").onpointerup = event => {
    if (!pointers.delete(event.pointerId) || moved || field !== volume) return;
    const rect = $("field").getBoundingClientRect();
    const point = volume.pick((event.clientX - rect.left) / rect.width,
        (event.clientY - rect.top) / rect.height, $("depth").valueAsNumber / 100);
    if (point) perturb(...point);
};
$("field").onlostpointercapture = event => pointers.delete(event.pointerId);
$("field").addEventListener("wheel", event => {
    if (field !== volume || event.ctrlKey) return;
    event.preventDefault();
    orbit(0, 0, Math.exp(-event.deltaY * 0.0012));
}, { passive: false });
$("field").onkeydown = event => {
    if (field !== volume) return;
    const move = {
        ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1],
        "+": [0, 0, 1.12], "=": [0, 0, 1.12], "-": [0, 0, 1 / 1.12],
    }[event.key];
    if (move) {
        event.preventDefault();
        orbit(...move);
    }
};
$("expandView").onclick = () => {
    const expanded = $("viewer").classList.toggle("expanded");
    $("expandView").querySelector("use").setAttribute("href", expanded ? "#shrink" : "#expand");
    const label = expanded ? "Exit expanded view" : "Expand field";
    $("expandView").setAttribute("aria-label", label);
    $("expandView").title = label;
    field.draw(0);
};
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && $("viewer").classList.contains("expanded")) $("expandView").click();
    if (event.code === "Space" && event.target === document.body && page === "simulator") {
        event.preventDefault();
        setPlayback(!running);
    }
});

function prepare(canvas) {
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = devicePixelRatio;
    const width = Math.round(w * ratio), height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
}

function line(canvas, rows, key, axes = false) {
    const { ctx, w, h } = prepare(canvas);
    if (!w) return;
    const values = rows.map(row => row[key]).filter(Number.isFinite);
    const color = signals[key][1];
    let lo = Math.min(...values), hi = Math.max(...values);
    const left = axes ? 62 : 1, right = w - (axes ? 15 : 1);
    const top = axes ? 14 : 4, bottom = h - (axes ? 29 : 3);
    const x = i => left + (right - left) * i / (rows.length - 1);
    if (!values.length) {
        if (axes) {
            ctx.fillStyle = "#5e7179";
            ctx.font = "600 13px Manrope";
            ctx.textAlign = "center";
            ctx.fillText(key === "recovery" ? "Apply a perturbation to begin." : "No resolved samples.", w / 2, h / 2);
        }
        return;
    }
    const pad = Math.max((hi - lo) * 0.06, Math.abs(hi) * 0.002, 0.0006);
    lo -= pad;
    hi += pad;
    const y = value => bottom - (bottom - top) * (value - lo) / (hi - lo);
    if (axes) {
        ctx.font = "500 11px Plex";
        ctx.fillStyle = "#657984";
        ctx.textAlign = "right";
        for (let j = 0; j <= 4; j++) {
            const v = lo + (hi - lo) * j / 4;
            ctx.fillText(format(key, v), left - 10, y(v) + 4);
            ctx.fillStyle = "#e5ebed";
            ctx.fillRect(left, y(v), right - left, 1);
            ctx.fillStyle = "#657984";
        }
        ctx.textAlign = "center";
        const ticks = w < 500 ? 3 : 6;
        for (let j = 0; j <= ticks; j++) {
            const i = Math.round(j * (rows.length - 1) / ticks);
            ctx.fillText(rows[i].time.toFixed(1), x(i), bottom + 21);
        }
        for (const e of events) {
            if (e.time < rows[0].time) continue;
            ctx.fillStyle = e.event === "rejuvenate" ? "#087f76" : "#db743d";
            ctx.fillRect(x((e.time - rows[0].time) / Fluid.SAMPLE), top, 1.5, bottom - top);
        }
    }
    const first = rows.findIndex(row => row[key] != null);
    const path = new Path2D();
    rows.forEach((row, i) => {
        if (row[key] == null) return;
        if (i === first || rows[i - 1][key] == null) path.moveTo(x(i), y(row[key]));
        else path.lineTo(x(i), y(row[key]));
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = axes ? 2 : 1.7;
    ctx.lineJoin = "round";
    ctx.stroke(path);
    if (values.length === rows.length - first) {
        path.lineTo(right, bottom + 1);
        path.lineTo(x(first), bottom + 1);
        const gradient = ctx.createLinearGradient(0, top, 0, bottom);
        gradient.addColorStop(0, color + "30");
        gradient.addColorStop(1, color + "00");
        ctx.fillStyle = gradient;
        ctx.fill(path);
    }
    if (axes && hover != null) {
        const i = Math.max(0, Math.min(rows.length - 1, Math.round((hover - left) / (right - left) * (rows.length - 1))));
        ctx.fillStyle = "#59737e";
        ctx.fillRect(x(i), top, 1, bottom - top);
        const tip = $("tooltip");
        tip.textContent = `t ${rows[i].time.toFixed(1)} : ${format(key, rows[i][key])}`;
        tip.hidden = false;
        tip.style.left = `${Math.min(w - tip.offsetWidth, x(i) + 4)}px`;
    }
}

function drawGraph() {
    const key = $("signal").value;
    $("definition").textContent = signals[key][2];
    line($("graph"), sampleHistory(), key, true);
}
$("signal").onchange = drawGraph;
$("graph").onpointermove = event => { hover = event.offsetX; drawGraph(); };
$("graph").onpointerleave = () => { hover = null; $("tooltip").hidden = true; drawGraph(); };

function render(prime = false, deferDraw = false) {
    if (field === volume && !run.shadow) volume.marker = null;
    field.sample(run.state, run.p);
    if (!deferDraw) field.draw(0, prime);
    const row = records.at(-1);
    $("time").textContent = `t = ${row.time.toFixed(1)}`;
    $("age").value = row.age * 100;
    $("ageValue").textContent = (row.age * 100).toFixed(1) + "%";
    fillRange($("age"));
    if (run.shadow) notify(`Recovery ${format("recovery", row.recovery)}  \u00b7  ${row.probeTime.toFixed(1)} / 4.0`);
    else if (row.probeTime === 4 && records.at(-2)?.probeTime !== 4) {
        notify(`At +4: ${format("recovery", row.recovery)} recovered`, 2500);
    }
    const windowRows = records.slice(-model.WINDOW);
    for (const tile of $("metrics").children) {
        const key = tile.dataset.key;
        tile.querySelector("strong").textContent = format(key, row[key]);
        const canvas = tile.querySelector("canvas");
        if (key === "recovery") {
            canvas.hidden = row.recovery == null;
            tile.querySelector("small").hidden = !canvas.hidden;
        }
        line(canvas, windowRows, key);
    }
    drawGraph();
}

function tick(now) {
    const dt = Math.max(0, Math.min(0.15, (now - last) / 1000)) * Number($("speed").value);
    last = now;
    if (running && page === "simulator" && !document.hidden) {
        elapsed += dt;
        let changed = false;
        while (elapsed >= model.SAMPLE) {
            if ($("auto").checked && run.p.age < 1) {
                run.configure(Math.min(1, run.p.age + model.SAMPLE / 120));
            }
            run.advance();
            record();
            elapsed -= model.SAMPLE;
            changed = true;
        }
        if (changed) render(false, true);
        field.draw(dt);
    }
    if (page === "simulator") frame = requestAnimationFrame(tick);
}

function meanSD(arm, key) {
    const values = trials.filter(r => r.arm === arm).map(r => r[key]).filter(Number.isFinite);
    const mean = values.reduce((sum, x) => sum + x, 0) / values.length;
    const sd = Math.sqrt(values.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (values.length - 1));
    return { mean, sd, count: values.length };
}

function summarize(label, first) {
    const arms = ["Young", "Aged", "Rejuvenated"];
    const matches = trials.filter((young, i) => {
        if (young.arm !== "Young") return false;
        const aged = trials[i + 1];
        return aged.activity > young.activity && aged.switchGain < young.switchGain && aged.recovery < young.recovery;
    }).length;
    $("resultTitle").textContent = label;
    $("seeds").textContent = `Seeds ${first} to ${first + 7}`;
    $("finding").innerHTML = `<b>${matches} of 8</b> aged fluids showed more activity, a weaker goal response and worse recovery than their young counterparts.`;
    $("bars").replaceChildren();
    $("rows").replaceChildren();
    for (const key of ["activity", "switchGain", "recovery", "control", "alignment", "order", "error", "dimension", "correlation", "gap", "entropy", "expense", "spent", "speed"]) {
        const stats = arms.map(arm => meanSD(arm, key));
        const name = key === "switchGain" ? "Goal response" : signals[key][0];
        const tr = $("rows").insertRow();
        tr.insertCell().textContent = name;
        for (const { mean, sd, count } of stats) {
            tr.insertCell().textContent = count < 2 ? "\u2014" : `${format(key, mean)} \u00b1 ${format(key, sd)}${count < 8 ? ` (n=${count})` : ""}`;
        }
        if (!["activity", "switchGain", "recovery"].includes(key)) continue;
        const min = Math.min(0, ...stats.map(s => s.mean));
        const max = Math.max(0.001, ...stats.map(s => s.mean));
        const pct = x => 100 * x / (max - min);
        const chart = document.createElement("div");
        chart.innerHTML = `<h3>${name}</h3>` + stats.map(({ mean }, i) =>
            `<div class="bar">${arms[i]}<div style="--zero:${pct(-min)}%">
                <i style="margin-left:${pct(Math.min(0, mean) - min)}%;width:${pct(Math.abs(mean))}%"></i>
            </div><span>${format(key, mean)}</span></div>`
        ).join("");
        $("bars").append(chart);
    }
    $("results").hidden = false;
}

async function experiment() {
    if (!$("seed").reportValidity()) return;
    const solver = model;
    const first = $("seed").valueAsNumber;
    const profile = $("experimentProfile");
    const config = { ...(Fluid.presets[profile.value] || settings) };
    const label = profile.selectedOptions[0].textContent;
    const button = $("experimentRun");
    const batch = [];
    $("results").hidden = true;
    $("use2D").disabled = $("use3D").disabled = button.disabled = profile.disabled = $("seed").disabled = true;
    if (page === "experiments") $("export").disabled = true;
    for (let i = 0; i < 8; i++) {
        button.querySelector("span").textContent = `Trial ${i + 1} of 8`;
        // Yield between solver blocks so controls and progress stay responsive offline.
        const stages = solver.trialStages(first + i, config);
        let step;
        do {
            await new Promise(resolve => setTimeout(resolve, 0));
            step = stages.next();
        } while (!step.done);
        batch.push(...step.value);
    }
    trials = batch;
    summarize(label, first);
    button.querySelector("span").textContent = "Run 8 trials";
    $("use2D").disabled = $("use3D").disabled = button.disabled = profile.disabled = $("seed").disabled = false;
    $("export").disabled = false;
}
$("experimentRun").onclick = experiment;

const cohort = createCohortView(() => loadVolume().model);
const tissue = createTissue();
const collagen = createCollagenView();
let stackView, matrixView, tensorView, fatigueView, flexView, pendingLoad;
function getMatrixView() {
    matrixView ??= createMatrixView(downloadRows, load => {
        pendingLoad = load;
        location.hash = "volume";
    });
    return matrixView;
}
const skinLab = createSkinLab(() => getMatrixView().snapshot());
const calibration = createCalibrationView();
function downloadRows(rows, name) {
    const keys = Object.keys(rows[0]);
    const csv = [keys.join(","), ...rows.map(row => keys.map(k => row[k]).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

$("export").onclick = () => {
    if (page === "flexibility") return downloadRows(flexView.exportRows(), "rheos-flexibility.csv");
    if (page === "fatigue") return downloadRows(fatigueView.exportRows(), "rheos-fatigue-history.csv");
    if (page === "volume") return downloadRows(stackView.exportRows(), "rheos-dermal-texture.csv");
    if (page === "calibration") return downloadRows(calibration.rows(), "rheos-wrinkle-calibration.csv");
    if (skinLab.pages.includes(page)) return downloadRows(skinLab.exportRows(), `rheos-${page}.csv`);
    if (page === "matrix") return downloadRows(matrixView.exportRows(), "rheos-matrix-model.csv");
    if (page === "tensor") return downloadRows(tensorView.exportRows(), "rheos-3d-loads.csv");
    const rows = page === "collagen" ? collagen.exportRows() : page === "sandbox" ? tissue.exportRows() : page === "longevity" ? cohort.exportRows()
        : page === "experiments" ? trials : records;
    downloadRows(rows, page === "collagen" ? "rheos-collagen.csv" : page === "sandbox" ? "rheos-network-model.csv"
        : page === "longevity" ? `rheos-longevity-${rows[0].population}-${rows[0].intervention}.csv`
        : `rheos-${rows[0].dimensions}d-${page}-seed-${rows[0].seed}.csv`);
};

function route() {
    const hash = location.hash.slice(1);
    cancelAnimationFrame(frame);
    const planarStart = new URLSearchParams(location.search).get("mode") === "2d";
    const architecture = ["collagen", "volume", "fatigue", "flexibility", "matrix", "tensor"];
    page = [...skinLab.pages, ...architecture, "calibration", "sandbox", "longevity", "simulator", "experiments", "model"].includes(hash) ? hash : planarStart ? "simulator" : "quality";
    for (const section of document.querySelectorAll("main > section")) section.hidden = section.id !== page;
    $("skArchitecture").hidden = !architecture.includes(page);
    $("qualityNav").hidden = !["quality","calibration"].includes(page);
    $("labNav").hidden = !["rejuvenation","fibers","fiberdata"].includes(page);
    const parent = architecture.includes(page) ? "collagen" : page === "calibration" ? "quality"
        : !$("labNav").hidden ? "rejuvenation" : page;
    for (const link of document.querySelectorAll("nav a, #skArchitecture a, #qualityNav a, #labNav a")) {
        const current = link.closest("nav") ? parent : page;
        if (link.hash === "#" + current) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    }
    $("export").hidden = page === "model";
    $("export").disabled = page === "experiments" && $("experimentRun").disabled;
    $("export").title = page === "calibration" ? "Export the selected analysis and input settings"
        : skinLab.pages.includes(page) ? "Export the current reference or model results"
        : page === "collagen" ? "Export measured, digitized and modeled collagen data"
        : page === "volume" ? "Export the selected region's 16 depth bands and modeled stretch"
        : page === "fatigue" ? "Export the shared history and all four repair trajectories"
        : page === "flexibility" ? "Export the two complete gripped test trajectories"
        : page === "matrix" ? "Export both model trajectories and placement sensitivity"
        : page === "tensor" ? "Export the current deformation, strain and stress tensors for all three states"
        : page === "sandbox" ? "Export tissue history, swap results and injury comparison"
        : page === "longevity" ? "Export age-specific survival and recovery results"
        : page === "experiments" ? "Export trial results" : "Export live simulation history";
    const fluidPage = page === "simulator" || page === "experiments";
    if (fluidPage && !run) {
        if (planarStart) switchModel(Fluid);
        else openVolume();
    }
    $("modelSize").textContent = fluidPage ? `Dimensionless model \u00b7 ${model.M} real modes`
        : page === "sandbox" ? "Simulated network \u00b7 72 nodes" : page === "longevity" ? "U.S. period life tables \u00b7 2023" : "";
    $("labName").textContent = skinLab.pages.includes(page) || page === "calibration" ? $(page).querySelector("h1").textContent
        : fluidPage ? "Active fluid simulator" : page === "sandbox" ? "Hypothetical network"
        : page === "matrix" ? "Cross-study matrix experiment"
        : page === "tensor" ? "3D loading model"
        : page === "fatigue" ? "Fatigue and repair"
        : page === "flexibility" ? "Reversible flexibility"
        : page === "collagen" ? "Human collagen" : page === "volume" ? "Dermal microscopy" : "Aging and longevity";
    if (page !== "collagen") collagen.pause();
    skinLab.show(page);
    if (page === "calibration") calibration.show();
    if (page === "matrix") getMatrixView().show();
    else matrixView?.pause();
    if (page === "tensor") {
        tensorView ??= createTensorView();
        tensorView.show(getMatrixView().snapshot());
    } else tensorView?.hide();
    if (page === "fatigue") {
        fatigueView ??= createFatigueView(downloadRows,load=>{
            pendingLoad = load;
            location.hash = "volume";
        });
        fatigueView.show();
    } else fatigueView?.pause();
    if (page === "flexibility") {
        flexView ??= createFlexView(downloadRows);
        flexView.show();
    } else flexView?.hide();
    if (page === "volume") {
        stackView ??= createDermalVolume(downloadRows);
        stackView.show(pendingLoad);
        pendingLoad = null;
    } else stackView?.hide();
    if (page !== "sandbox") tissue.pause();
    if (page === "longevity") cohort.redraw();
    if (page === "experiments" && trials[0]?.dimensions !== model.dimensions && !$("experimentRun").disabled) experiment();
    if (page === "simulator") {
        render(true);
        last = performance.now();
        frame = requestAnimationFrame(tick);
    }
    window.scrollTo(0, 0);
}

setPlayback(running);
$("depth").oninput();
$("startup").hidden = true;
route();
window.addEventListener("hashchange", route);
window.addEventListener("resize", () => {
    if (page === "simulator") render();
});
