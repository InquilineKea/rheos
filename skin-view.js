"use strict";

function createSkinLab(snapshot) {
    const pages = ["quality", "living", "resilience", "expressions", "rejuvenation", "fibers", "fiberdata"];
    const el = key => document.getElementById("sk" + key);
    const percent = v => `${(100*v).toFixed(1)}%`;
    const number = v => Number(v.toFixed(3)).toString();
    const choices = (node, current) => {
        for (const btn of node.querySelectorAll("button")) btn.setAttribute("aria-pressed", btn.value === String(current));
    };
    const fill = input => input.style.setProperty("--portion", `${100*(input.valueAsNumber-input.min)/(input.max-input.min)}%`);
    const sites = ["Forehead", "Cheek", "Neck", "D\u00e9collet\u00e9", "Hand"];
    const ages = ["20-29", "30-39", "40-49", "50-59", "60-69"];
    const { reference, poses } = SkinData;
    const groups = {
        Overview: ["R7","R2","R0","CM","SEw","SEr","DSC","EI"],
        Mechanics: ["R0","R1","R2","R3","R4","R5","R6","R7","R8","R9"],
        "Hydration & texture": ["CM","SEr","SEsc","SEsm","SEw"],
        "Color & gloss": ["MI","EI","DSC"],
    };
    const metrics = {
        CM: ["Surface hydration","CM","Capacitance of the stratum corneum, not water loss."],
        R0: ["Maximum distension","mm","Maximum skin displacement during the first suction."],
        R1: ["Residual deformation","mm","Remaining displacement after the first release."],
        R2: ["Overall recovery","ratio","Total retraction divided by peak distension after the first suction."],
        R3: ["Last peak","mm","Peak distension in the final cycle."],
        R4: ["Final residual","mm","Remaining displacement after the last release."],
        R5: ["Net elasticity","ratio","Immediate retraction divided by immediate distension."],
        R6: ["Viscoelastic ratio","ratio","Delayed distension divided by immediate distension."],
        R7: ["Immediate recoil","ratio","The fraction of peak skin displacement recovered immediately after suction stops."],
        R8: ["Total retraction","mm","Displacement recovered in the first cycle."],
        R9: ["Repeated distension","mm","Last peak minus first peak during five suction cycles."],
        SEr: ["Roughness","SELS","Image-derived surface roughness index, not a height in micrometers."],
        SEsc: ["Scaliness","SELS","Image-derived index of surface scaling."],
        SEsm: ["Smoothness","SELS","Instrument index of surface relief, not a subjective rating."],
        SEw: ["Wrinkles","SELS","Instrument wrinkle index, not a count or depth."],
        MI: ["Melanin index","MX","Optical absorption index, not pigment uniformity."],
        EI: ["Erythema index","MX","Optical redness index, not a diagnosis."],
        DSC: ["Gloss","GL","Gloss with diffuse scattering correction."],
    };
    let active, metric = "R7", group = "Overview", age = 4, site = 1, animation;
    const addOptions = (select, entries) => entries.forEach(([k,v]) => select.add(new Option(v,k)));
    addOptions(el("Site"), Object.entries(sites));
    addOptions(el("Age"), Object.entries(ages));
    addOptions(el("Metric"), Object.entries(metrics).map(([k,m]) => [k, `${m[0]} / ${k}`]));
    const buttons = (key, entries, select) => {
        const host = el(key);
        for (const [id,label] of entries) {
            const b = document.createElement("button");
            b.type = "button";
            b.value = id;
            b.textContent = label;
            b.onclick = () => select(id);
            host.append(b);
        }
    };
    const dataAt = (key, i = age) => reference[key].values[i][site];
    const bounds = key => {
        const values = ages.map((_,i) => dataAt(key,i));
        return [Math.min(0, ...values.map(([,m,s]) => m-s)), 1.09*Math.max(...values.map(([,m,s]) => m+s))];
    };
    function chartSize(svg) {
        const w = Math.max(230, svg.clientWidth), h = svg.clientHeight || 230;
        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        return [w,h];
    }
    function qualityChart() {
        const plot = el("Chart"), [w,h] = chartSize(plot);
        const [lo,hi] = bounds(metric);
        const y = v => h - 15 - (v-lo)/(hi-lo)*(h-33);
        const step = (w-47)/5;
        plot.innerHTML = Array.from({length:5}, (_,i) => {
            const val = lo + (hi-lo)*i/4;
            return `<path class="guide" d="M45 ${y(val)}H${w}"/><text x="40" y="${y(val)+4}" text-anchor="end">${number(val)}</text>`;
        }).join("") + ages.map((label,i) => {
            const [,mean,sd] = dataAt(metric,i), x = 46 + (i+.5)*step, cap = Math.min(10,step/5);
            return `<g data-age="${i}" class="${i === age ? "sk-current" : ""}">
                <rect x="${x-step*.47}" y="1" width="${step*.94}" height="${h-1}" rx="9"/>
                <path d="M${x} ${y(mean-sd)}V${y(mean+sd)}M${x-cap} ${y(mean-sd)}h${cap*2}M${x-cap} ${y(mean+sd)}h${cap*2}"/>
                <circle cx="${x}" cy="${y(mean)}" r="${i === age ? 7 : 5}"/>
                <title>${label}: ${mean} +/- ${sd}</title></g>`;
        }).join("");
    }

    const initialTexture = SkinScenes.textures(Skin.baseline);
    const { layers } = SkinScenes;
    const units = () => layers.map(() => 1);
    function quality() {
        el("Metric").value = metric;
        el("Site").value = site;
        el("Age").value = age;
        choices(el("Decades"), age);
        choices(el("Groups"), group);
        const [n,m,s,q1,median,q3] = dataAt(metric);
        const [,unit,note] = metrics[metric];
        el("Citation").href = "https://doi.org/" + reference[metric].doi;
        el("Value").textContent = `${m} ${unit}`;
        el("Definition").textContent = note;
        el("Band").textContent = `n = ${n} \u00b7 Mean ${m} \u00b1 ${s} SD` +
            (median == null ? " \u00b7 Quartiles not reported in this table." : ` \u00b7 Median ${median} \u00b7 Middle 50%: ${q1} to ${q3}`);
        el("Profile").textContent = `${sites[site]} \u00b7 ages ${ages[age]}`;
        el("Summary").innerHTML = groups[group].map(key => {
            const [n,mean,sd] = dataAt(key);
            const [lo,hi] = bounds(key), pos = v => 100*(v-lo)/(hi-lo);
            return `<button value="${key}" aria-pressed="${metric===key}">
                <span>${metrics[key][0]} <small>${key}</small></span>
                <span class="sk-interval"><i style="left:${pos(mean-sd)}%;width:${pos(mean+sd)-pos(mean-sd)}%"></i>
                <b style="left:${pos(mean)}%"></b></span>
                <span>${mean} &plusmn; ${sd} ${metrics[key][1]}</span><small>n=${n}</small></button>`;
        }).join("");
        qualityChart();
        SkinScenes.skin(el("Preview"), initialTexture, [.58,.44], units(), .045, -1);
    }
    function setAge(index) { age = Number(index); quality(); }
    buttons("Decades", Object.entries(ages), setAge);
    buttons("Groups", Object.keys(groups).map(g => [g,g]), g => {
        group = g;
        if (!groups[g].includes(metric)) metric = groups[g][0];
        quality();
    });
    el("Chart").onclick = e => {
        const bar = e.target.closest("[data-age]");
        if (bar) setAge(bar.dataset.age);
    };
    el("Summary").onclick = e => {
        const btn = e.target.closest("button");
        if (btn) { metric = btn.value; quality(); el("Metric").focus({preventScroll:true}); el("Metric").scrollIntoView({block:"nearest"}); }
    };
    el("Age").onchange = e => setAge(e.target.value);
    el("Site").onchange = e => { site = +e.target.value; quality(); };
    el("Metric").onchange = e => {
        metric = e.target.value;
        if (!groups[group].includes(metric)) group = Object.keys(groups).find(g => groups[g].includes(metric));
        quality();
    };

    const labels = { collagen:"Collagen support", elastin:"Elastic integrity", hydration:"Hydration", cells:"Cell capacity" };
    const armNames = { control:"Untreated", ...labels, combined:"Combined" };
    const defaults = { collagen:.8, elastin:.7, hydration:.8, cells:.65 };
    let base = { ...Skin.baseline }, doses = { ...defaults }, steps = 12, arm = "control";
    let protocol = { ...Skin.protocol }, pose = "smile", donor = "pp01", source = "manual";
    const fields = new Map();
    function currentField() {
        const mesh = poses[donor][pose];
        if (!fields.has(mesh)) fields.set(mesh, Skin.field(mesh));
        return fields.get(mesh);
    }
    const network = createFiberModel(Skin,CollagenData);
    const isNetwork = key => Object.hasOwn(network.arms,key);
    let lastNetwork = "structure", lastSimple = "control";
    function choose(key) {
        arm = key;
        if (isNetwork(key)) lastNetwork = key;
        else lastSimple = key;
    }
    const fibers = createFiberView(network,()=>({
        base,steps,protocol,donor,pose,arm,mesh:poses[donor][pose],field:currentField(),
    }),choose);
    const evidence = createFiberEvidence(CollagenData.samples);
    const state = (key = arm) => isNetwork(key) ? network.tissue(fibers.settings,key,base,steps,protocol)
        : Skin.restore(base,key === "combined" ? doses : key === "control" ? {} : { [key]:doses[key] },steps);
    const bar = document.createElement("div");
    bar.className = "panel sk-strip";
    bar.innerHTML = `<label>Model scenario<select id="skArm"></select></label>
        <div id="skLevels"></div><details><summary>Set baseline</summary><div id="skBase"></div>
        <p id="skBaseNote"></p></details><a id="skFiberLink" href="#fibers" hidden>Edit fiber network &rarr;</a>`;
    document.querySelector("#living .sk-state").append(bar);
    addOptions(el("Arm"),Object.entries(armNames));
    const fiberGroup = document.createElement("optgroup");
    fiberGroup.label = "Collagen networks";
    for (const [key,name] of Object.entries(network.arms)) fiberGroup.append(new Option("Fibers: "+name,key));
    el("Arm").append(fiberGroup);
    el("Arm").onchange = e => { choose(e.target.value); refresh(); };
    function slider(parent, id, label, min, max, get, set, unit = "%") {
        const div = document.createElement("div");
        div.innerHTML = `<label class="sk-slider" for="sk${id}">${label}<output for="sk${id}"></output></label>
            <input type="range" min="${min}" max="${max}" id="sk${id}">`;
        el(parent).append(div);
        const input = el(id);
        input.oninput = () => { set(input.valueAsNumber); refresh(); };
        return () => {
            input.value = get();
            fill(input);
            div.querySelector("output").textContent = input.value + unit;
        };
    }
    const baseInputs = Skin.keys.map(k => slider("Base","base"+k,labels[k],0,100,
        () => Math.round(100*base[k]), v => { base[k] = v/100; source = "manual"; }));
    const doseInputs = Skin.keys.map(k => slider("Doses","dose"+k,labels[k],0,100,
        () => 100*doses[k], v => { doses[k] = v/100; choose("combined"); }));
    doseInputs.push(slider("Doses","Steps","Turnover steps",0,60,() => steps, v => { steps = v; },""));
    const shared = Skin.keys.slice(1).map(k=>slider("FiberShared","shared"+k,labels[k],0,100,
        ()=>Math.round(100*base[k]),v=>{base[k]=v/100;source="manual";}));
    shared.push(slider("FiberShared","FiberSteps","Turnover steps",0,60,()=>steps,v=>{steps=v;},""));
    function status() {
        fiberGroup.disabled = fiberGroup.hidden = active==="rejuvenation";
        el("Arm").value = arm;
        baseInputs.forEach(f => f());
        const current = state();
        el("Base").firstElementChild.hidden = !!current.network;
        el("FiberLink").hidden = !current.network;
        el("Levels").innerHTML = Skin.keys.map(k => `<span>${k==="collagen" && current.network ? "Collagen density" : labels[k]}<b>${percent(current[k])}</b></span>`).join("");
        el("BaseNote").textContent = current.network ? `Network after ${steps} mass-balanced turnover steps. Compare with the original fiber baseline.` :
            `Assumed fractions before ${steps} turnover steps. Changes apply to the shared tissue state.`;
    }
    let thickness = units(), picked = 3, texture;
    function layerScene() {
        SkinScenes.skin(el("Layers"), texture, layerCamera.angles, thickness, el("Gap").valueAsNumber/960, picked);
    }
    const layerCamera = SkinScenes.orbit(el("Layers"),[.53,.42],layerScene);
    buttons("LayerList", layers.map(([name],i) => [i,name]), i => { picked = i; living(); });
    layers.forEach((row,i) => el("LayerList").children[i].style.setProperty("--layer",row[1]));
    el("Gap").oninput = () => { fill(el("Gap")); layerScene(); };
    el("Thickness").oninput = e => { thickness[picked] = e.target.valueAsNumber/100; living(); };
    el("Home").onclick = () => { thickness = units(); el("Gap").value = 36; layerCamera.reset(); living(); };
    function living() {
        choices(el("LayerList"),picked);
        el("Anatomy").textContent = layers[picked][2];
        el("Thickness").value = thickness[picked]*100;
        document.querySelector('output[for="skThickness"]').textContent = `${el("Thickness").value}%`;
        fill(el("Gap")); fill(el("Thickness"));
        layerScene();
    }

    function stop() {
        fibers.stop();
        cancelAnimationFrame(animation);
        animation = null;
        el("Run").textContent = "Play test";
        el("Animate").textContent = "Play expression";
    }
    function play(button, slider, seconds, draw) {
        if (animation != null) return stop();
        const start = performance.now(), max = Number(slider.max);
        const at = slider.valueAsNumber >= max ? 0 : slider.valueAsNumber/max;
        button.textContent = "Pause";
        function tick(now) {
            const q = Math.min(1, at + (now-start)/(1000*seconds));
            slider.value = q*max;
            draw();
            if (q < 1) animation = requestAnimationFrame(tick);
            else stop();
        }
        animation = requestAnimationFrame(tick);
    }
    const testInputs = [
        slider("ProtocolSliders","Amplitude","Applied level",3,35,() => protocol.amplitude*100,v => {protocol.amplitude=v/100;}),
        slider("ProtocolSliders","Hold","Hold",1,12,() => protocol.hold,v => {protocol.hold=v;}," s"),
        slider("ProtocolSliders","Rest","Recover",1,15,() => protocol.rest,v => {protocol.rest=v;}," s"),
        slider("ProtocolSliders","Cycles","Cycles",1,50,() => protocol.cycles,v => {protocol.cycles=v;},""),
    ];
    let selected, untreated, traceMarker;
    const scrub = el("Scrub");
    function moment() {
        const r = selected.rows[scrub.valueAsNumber];
        fill(scrub);
        traceMarker(r);
        el("Moment").textContent = `${r.time.toFixed(2)} s / cycle ${r.cycle} / ${r.phase}`;
        el("Instant").textContent = `${percent(r.strain)} strain \u00b7 ${number(r.stress)} stress`;
    }
    function trace() {
        const plot = el("Trace"), [w,h] = chartSize(plot), key = el("Quantity").value;
        const xKey = key === "loop" ? "strain" : "time", yKey = key === "loop" ? "stress" : key;
        const all = [...selected.rows,...untreated.rows];
        const maxX = Math.max(...all.map(r => r[xKey])), maxY = Math.max(...all.map(r => r[yKey]))*1.08;
        const x = v => 51+(w-68)*v/maxX, y = v => h-50-(h-67)*v/maxY;
        const value = (key,v) => key === "strain" ? percent(v) : number(v);
        const line = rows => rows.map(r => `${x(r[xKey]).toFixed(2)},${y(r[yKey]).toFixed(2)}`).join(" ");
        el("TraceTitle").textContent = {strain:"Strain (%)", stress:"Normalized stress",loop:"Stress vs strain",loss:"Viscous loss"}[key];
        plot.innerHTML = Array.from({length:5}, (_,i) => {
            const a = i*maxX/4, b = i*maxY/4;
            return `<path class="guide" d="M51 ${y(b)}H${w-17}"/><text x="45" y="${y(b)+4}" text-anchor="end">${value(yKey,b)}</text>
                <text x="${x(a)}" y="${h-30}" text-anchor="middle">${value(xKey,a)}</text>`;
        }).join("") + `<text x="${w/2}" y="${h-6}" text-anchor="middle">${xKey==="time"?"Time (s)":"Strain"}</text>
            <polyline stroke="#087f76" stroke-width="3" points="${line(selected.rows)}"/>
            <polyline stroke="#ad511f" stroke-dasharray="6 5" stroke-width="2" points="${line(untreated.rows)}"/>
            <circle r="6" stroke="white" stroke-width="2" fill="#173a56"/>`;
        const dot = plot.querySelector("circle");
        traceMarker = r => {dot.setAttribute("cx",x(r[xKey]));dot.setAttribute("cy",y(r[yKey]));};
        moment();
    }
    function resilience() {
        const oldProgress = scrub.valueAsNumber / +scrub.max;
        selected = Skin.probe(state(), protocol);
        untreated = Skin.probe(state(isNetwork(arm) ? "reference" : "control"),protocol);
        scrub.max = selected.rows.length-1;
        scrub.value = oldProgress*scrub.max;
        el("Mode").value = protocol.mode;
        el("Wear").checked = protocol.fatigue;
        testInputs.forEach(f => f());
        el("Amplitude").previousElementSibling.firstChild.textContent = protocol.mode === "creep" ? "Stress (% reference modulus)" : "Applied strain";
        trace();
        const change = protocol.mode === "creep" ? ["Creep strain","creep"] : ["Stress relaxation","relaxation"];
        const columns = [["Peak strain","peak"],change,["Immediate recoil","immediate"],["Recovered","recovery"],["Residual strain","residual"],["Viscous loss","loss"]];
        const cells = (name, row) => `<tr><th>${name}</th>${columns.map(([,k]) =>
            `<td>${k === "loss" ? row[k].toFixed(5) : percent(row[k])}</td>`).join("")}</tr>`;
        el("Results").innerHTML = `<div class="sk-over"><table><thead><tr><th>Model</th>${columns.map(([l])=>`<th>${l}</th>`).join("")}</tr></thead>
            <tbody>${cells("First",selected.first)}${cells("Last",selected.last)}${cells("Untreated last",untreated.last)}</tbody></table></div>
            <p>Recovery half-time ${selected.last.halfTime.toFixed(2)} s &middot; Stiffness retained ${percent(selected.retained)} &middot; Cumulative viscous loss ${selected.loss.toFixed(4)}</p>`;
        el("Benchmark").innerHTML = (Math.max(selected.last.peak,untreated.last.peak) > .4 ?
            "<strong>Large strain: the linear approximation may be unreliable.</strong> " : "") +
            `<a href="#quality">Measured ${sites[site]}, ages ${ages[age]}</a>: first-cycle R7 ${percent(dataAt("R7")[1])}, R2 ${percent(dataAt("R2")[1])}. The study used 450 mbar suction, 2 s on / 2 s off. These are context, not calibration or a direct tensile comparison.`;
    }
    el("Run").onclick = () => play(el("Run"),scrub,Math.min(20,protocol.cycles*2.5+3),moment);
    el("Mode").onchange = e => {protocol.mode=e.target.value; refresh();};
    el("Wear").onchange = e => {protocol.fatigue=e.target.checked; refresh();};
    el("DefaultTest").onclick = () => {protocol={...Skin.protocol}; scrub.value=scrub.max; refresh();};
    el("Quantity").onchange = trace;
    scrub.oninput = () => {stop(); moment();};

    const clock = el("Time");
    const poseNames = { smile:"Smile",open:"Open mouth",pout:"Pout",puff:"Puff cheeks" };
    addOptions(el("Donor"), Object.keys(poses).map(k => [k,k]));
    el("Donor").onchange = e => {stop(); donor=e.target.value; clock.value=1.5; expression();};
    function drawExpression() {
        const mode = el("Map").value;
        const mesh = poses[donor][pose], field = currentField(), current = state();
        const time = clock.valueAsNumber, fraction = Skin.expression(current,time);
        const wrinkle = Skin.folds(field,current,fraction);
        fill(clock);
        SkinScenes.cheek(el("Cheek"),mesh,field,faceCamera.angles,mode === "compare" ? "fold" : mode,fraction,wrinkle);
        const held = time >= 1 && time <= 2;
        el("Phase").textContent = `${time.toFixed(2)} s / ${!time ? "rest" : held ? "pose" : time < 1 ? "loading" : "release"}`;
        el("FoldArea").textContent = percent(wrinkle.coverage);
        el("MeanFold").textContent = percent(wrinkle.mean);
    }
    function expression() {
        const mode = el("Map").value, fold = mode === "fold" || mode === "compare";
        const mesh = poses[donor][pose], field = currentField();
        choices(el("Poses"),pose);
        el("RecordedPanel").hidden = mode !== "compare";
        el("FaceTitle").textContent = fold ? "Simulated \u00b7 wrinkle relief" : "Pose strain on moving mesh";
        el("ColorKey").innerHTML = mode === "fold" ? "Simulated relief &middot; depth exaggerated" :
            `Pose ${mode === "max" ? "major" : "minor"} E &nbsp; &minus;20% <i></i> +20%`;
        el("CheekStats").innerHTML = `<p>Valid triangles <b>${mesh.tri.length} / ${mesh.total}</b></p>
            <p>Median minor / major E <b>${percent(field.min)} / ${percent(field.max)}</b></p>
            <p>Model fold area <b id="skFoldArea"></b></p><p>Mean amplitude / wavelength <b id="skMeanFold"></b></p>`;
        el("FieldNote").textContent = fold ? `Folds appear where modeled compression exceeds ${percent(Skin.folds(field,state(),1).threshold)}. Area uses the original triangle sizes.`
            : "Colors always show the published held-pose strain, clipped at +/-20%. The mesh moves; the recorded field stays fixed.";
        el("FrameNote").textContent = `Pose frame ${mesh.frame}, MAT slot ${mesh.trial}. ` +
            (mesh.trial !== 5 ? "Trial inferred from numeric image order. " : "") +
            "Strain colors saturate at \u00b120%. CSV retains outliers.";
        if (mode === "compare") SkinScenes.cheek(el("Recorded"),mesh,field,faceCamera.angles,"min",1);
        drawExpression();
    }
    const faceCamera = SkinScenes.orbit(el("Cheek"),[.32,.47],expression);
    buttons("Poses", Object.entries(poseNames), k => {stop(); pose=k; clock.value=1.5; expression();});
    el("Map").onchange = () => {stop(); expression();};
    el("Animate").onclick = () => {
        if (animation == null && clock.valueAsNumber === 1.5) clock.value = 0;
        play(el("Animate"),clock,6,drawExpression);
    };
    clock.oninput = () => {stop(); drawExpression();};
    for (const b of el("Jump").children) b.onclick = () => {clock.value=b.dataset.t; clock.oninput();};

    function experiments() {
        return Object.entries(armNames).map(([key,label]) => {
            const s = state(key), test = Skin.probe(s,protocol);
            return { key, label, ...s, recovered:test.last.recovery, residual:test.last.residual,
                retained:test.retained, loss:test.loss, foldArea:Skin.folds(currentField(),s,1).coverage };
        });
    }
    function lab() {
        doseInputs.forEach(f => f());
        el("LabProtocol").innerHTML = `<a href="#resilience">${protocol.cycles} cycles of ${protocol.mode}</a> &middot; ${protocol.hold} s hold / ${protocol.rest} s recovery &middot; <a href="#expressions">${poseNames[pose]} (${donor})</a>`;
        el("Arms").innerHTML = `<div><span>Scenario</span><span>Recovery</span><span>Fold area</span></div>`+
            experiments().map(r=>`<button value="${r.key}" aria-pressed="${r.key===arm}"><span>${r.label}</span>
                <span><i style="width:${100*r.recovered}%"></i><b>${percent(r.recovered)}</b></span><span>${percent(r.foldArea)}</span></button>`).join("");
        el("Imported").textContent = source === "manual" ? "Optional: replace baseline collagen support and capacity with support and output from the displayed matrix arm. This transfer is hypothetical." : `Baseline imported from ${source}. Changes there require re-import.`;
    }
    el("Arms").onclick = e => {
        const b = e.target.closest("button");
        if (b) { choose(b.value); status(); choices(el("Arms"),arm); }
    };
    el("ResetLab").onclick = () => {
        source="manual";base={...Skin.baseline}; doses={...defaults}; steps=12;choose("control");refresh();
    };
    el("Import").onclick = () => {
        const snap = snapshot(), r = snap.states[snap.arm === "control" ? 1 : 2];
        base.collagen = Math.min(1,r.support);
        base.cells = Math.min(1,r.output);
        source = `matrix step ${snap.step} (${snap.arm})`;
        choose("control");
        refresh();
    };
    function refresh() {
        stop();
        if (active === "quality") return quality();
        if (active === "fibers") {
            shared.forEach(f=>f());
            return fibers.draw();
        }
        status();
        if (active === "living") { texture=SkinScenes.textures(state(),fibers.sketch); living(); }
        if (active === "resilience") resilience();
        if (active === "expressions") expression();
        if (active === "rejuvenation") lab();
    }
    function show(page) {
        stop();
        active = pages.includes(page) ? page : null;
        if (!active) return;
        if (active === "fiberdata") return evidence.draw();
        if (active === "fibers") choose(lastNetwork);
        if (active === "rejuvenation") choose(lastSimple);
        if (active !== "quality" && active !== "fibers") document.querySelector(`#${page} .sk-state`).append(bar);
        refresh();
    }
    function exportRows() {
        if (active === "fiberdata") return evidence.rows();
        if (active === "fibers") return fibers.rows();
        if (active === "quality") return Object.entries(reference).flatMap(([key,r]) => r.values.map((row,i) => {
            const [n,mean,sd,q1,median,q3] = row[site];
            return { site:sites[site],age_band:ages[i],metric:key,unit:metrics[key][1],n,mean,sd,q1,median,q3,doi:r.doi };
        }));
        const meta = { baseline:source,steps, ...Object.fromEntries(Skin.keys.flatMap(k => [["base_"+k,base[k]],["dose_"+k,doses[k]]])) };
        if (active === "rejuvenation") return experiments().map(r=>({ ...meta,...protocol,pose,participant:donor,...r }));
        const current = state(), config = current.network ?
            {model:"hypothetical_fiber_network",arm,steps,elastin:base.elastin,hydration:base.hydration,cells:base.cells,
                ...current.network,angle_template:"S22_10pct",direction_doi:"10.1007/s10237-023-01813-3"} :
            { ...meta,arm,...current };
        if (active === "living") return layers.map(([name],i) => ({...config,schematic_layer:name,relative_thickness:thickness[i]}));
        if (active === "resilience") return selected.rows.map((r,i) => ({ ...config,...protocol,...r,
            untreatedStrain:untreated.rows[i].strain,untreatedStress:untreated.rows[i].stress,untreatedLoss:untreated.rows[i].loss }));
        const time = clock.valueAsNumber, f = Skin.expression(current,time), field = currentField();
        const fold = Skin.folds(field,current,f), mesh = poses[donor][pose];
        return field.elements.map((e,i) => ({ ...config,pose,participant:donor,doi:"10.5281/zenodo.13939433",
            frame:mesh.frame,mat_slot:mesh.trial,triangle:mesh.sourceIds[i],
            pose_Emin:e.min,pose_Emax:e.max,rest_mm2:e.area,model_seconds:time,model_fraction:f,
            model_amplitude_per_wavelength:fold.amplitudes[i] }));
    }
    document.addEventListener("visibilitychange", () => {if (document.hidden) stop();});
    window.addEventListener("resize", () => {
        if (active === "fibers") fibers.chart();
        if (active === "resilience") trace();
        if (active === "living") layerScene();
        if (active === "expressions") expression();
        if (active === "quality") quality();
    });
    return { pages, show, exportRows };
}
