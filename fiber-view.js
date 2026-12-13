"use strict";

function createFiberEvidence(samples) {
    const el = id => document.getElementById("fb"+id);
    const signed = n => (n>0?"+":"")+n.toFixed(2);
    const groups = new Map();
    for (const sample of samples) {
        el("Sample").add(new Option(sample.id,sample.id));
        if (!groups.has(sample.density)) groups.set(sample.density,[]);
        groups.get(sample.density).push(sample);
    }
    for (const d of [...groups.keys()].sort((a,b)=>a-b)) {
        if (groups.get(d).length>1) el("Reported").add(new Option(d.toFixed(2),d));
    }
    el("Reported").value = "0.48";
    el("Reported").onchange = () => {
        const group = groups.get(+el("Reported").value);
        el("Observed").innerHTML = `<table><thead><tr><th>Sample</th><th>Age (yr)</th><th>Fiber thickness (&micro;m)</th>
            <th>3D orientation index</th><th>Linear modulus E2 (MPa)</th></tr></thead><tbody>`+
            group.map(r=>`<tr><th>${r.id}</th><td>${r.age}</td><td>${r.thickness.toFixed(1)}</td><td>${r.orientation.toFixed(2)}</td>
                <td><span style="width:${100*r.e2/50}%"></span>${r.e2.toFixed(2)}</td></tr>`).join("")+"</tbody></table>";
    };
    el("Reported").onchange();
    el("Sample").value = "S22";
    let test;

    function inspect() {
        const {sample:s,actual,simple,full,gain,omitted} = test.rows[el("Sample").selectedIndex];
        for (const b of el("Gains").children) b.setAttribute("aria-pressed",b.value===s.id);
        el("Measurements").innerHTML = `${s.age} years &middot; density ${s.density.toFixed(2)} &middot; ${s.thickness} &micro;m fibers
            <br>3D orientation ${s.orientation.toFixed(2)} &middot; main angle ${s.angle}&deg;`;
        const max = Math.max(actual,simple,full);
        const age = el("Age").checked ? " + age" : "";
        el("Predictions").innerHTML = [["Measured",actual],["Density"+age,simple],["Density + architecture"+age,full]]
            .map(([name,v])=>`<div><div class="between"><span>${name}</span><b>${v.toFixed(2)} MPa</b></div>
                <div class="fb-track"><i style="width:${100*v/max}%"></i></div></div>`).join("");
        el("Single").textContent = `Adding architecture ${gain>=0?"reduced":"increased"} the error for ${s.id} by ${Math.abs(gain).toFixed(2)} MPa. Excluding ${s.id} entirely, the average gain is ${signed(omitted)} MPa.`;
    }
    function draw() {
        const age = el("Age").checked;
        test = Calibration.tensile(samples,el("Endpoint").value,age);
        const {rows,gain} = test, wins = rows.filter(r=>r.gain>0).length;
        el("Verdict").textContent = `Adding architecture ${gain>0?"lowers":"raises"} mean absolute error by ${Math.abs(gain).toFixed(2)} MPa. It helps in ${wins} of ${rows.length} cases.`;
        el("Scores").innerHTML = `<table><thead><tr><th>Held-out model</th><th>MAE (MPa)</th><th>RMSE (MPa)</th></tr></thead><tbody>`+
            [["simple","Density"],["full","Density + architecture"],["age","Age only"],["mean","Training mean"]]
                .map(([key,label],i)=>`<tr><th>${label}${age && i<2?" + age":""}</th><td>${test[key].mae.toFixed(2)}</td>
                    <td>${test[key].rmse.toFixed(2)}</td></tr>`).join("")+"</tbody></table>";
        const omission = rows.map(r=>r.omitted), min = Math.min(...omission), max = Math.max(...omission);
        el("Sensitivity").textContent = `After removing one specimen at a time and rerunning the test, the gain ranges from ${signed(min)} to ${signed(max)} MPa. `+
            (min<0 && max>0 ? "The direction reverses depending on which specimen is omitted." : "The direction stays the same in every rerun.");
        const extent = Math.max(...rows.map(r=>Math.abs(r.gain)));
        el("Gains").innerHTML = rows.map(({sample,gain})=>
            `<button value="${sample.id}">${sample.id}<span class="fb-axis"><i class="${gain<0?"fb-negative":""}"
                style="width:${50*Math.abs(gain)/extent}%"></i></span><b>${signed(gain)}</b></button>`).join("");
        inspect();
    }
    el("Gains").onclick = e => {
        const button = e.target.closest("button");
        if (button) {el("Sample").value=button.value; inspect();}
    };
    el("Sample").onchange = inspect;
    el("Age").onchange = el("Endpoint").onchange = draw;
    function rows() {
        return test.rows.map(({sample:s,actual,simple,full,gain,omitted},i)=>({
            doi:"10.1007/s10237-023-01813-3",table:"S1",method:"leave_one_specimen_out_OLS",
            endpoint:el("Endpoint").value,include_age:el("Age").checked,specimen:s.id,age_years:s.age,
            density:s.density,thickness_um:s.thickness,orientation_3d:s.orientation,main_angle_deg:s.angle,
            measured_MPa:actual,predicted_density_model_MPa:simple,predicted_with_structure_MPa:full,
            predicted_age_only_MPa:test.age.predictions[i],training_mean_MPa:test.mean.predictions[i],
            absolute_error_reduction_MPa:gain,mean_gain_if_omitted_MPa:omitted,
        }));
    }
    return {draw,rows};
}

function createFiberView(model, context, selectArm) {
    const el = id => document.getElementById("fb"+id);
    const pct = (x,n=1) => (100*x).toFixed(n)+"%";
    const settings = model.defaults();
    const metrics = {
        recovery:["Recovery","%",r=>100*r.probe.last.recovery],
        residual:["Residual strain","%",r=>100*r.probe.last.residual],
        stiffness:["Stiffness at 15%","relative",r=>model.pull(r.state.network,settings.angle,.15).stress/.15],
        sag:["Sag proxy","%",r=>100*r.state.network.sag],
        depth:["Mean fold depth","mm",r=>2*model.wavelength*r.fold.mean],
        texture:["RMS texture","mm",r=>model.wavelength*r.fold.rms],
        area:["Fold area","%",r=>100*r.fold.coverage],
    };
    const format = (k,value) => value.toFixed(metrics[k][1]==="%" ? 2 : 3) +
        (metrics[k][1]==="%" ? "%" : metrics[k][1]==="mm" ? " mm" : "");
    const keys = Object.keys(model.arms);
    for (const [key,[label]] of Object.entries(metrics)) el("Readout").add(new Option(label,key));
    el("Readout").onchange = draw;

    // A deterministic sample of the S22 histogram. Keep the very same fibers
    // in the denser rendering, so changes in the drawing are not sampling noise.
    let seed = 235;
    const random = () => (seed = seed*16807%2147483647)/2147483647;
    const fibers = Array.from({length:155},(_,i)=>{
        let q = ((i+.5)*.618033989)%1;
        const bin = model.bins.find(b=>(q-=b.weight)<=0);
        return {angle:bin.angle,x:random()*360-60,y:random()*300-60,
            phase:random()*6.28,gap:random(),bond:random(),ink:random()};
    });
    function sketch(canvas,state,strain=0) {
        const c = canvas.getContext("2d"), n = state.network;
        c.setTransform(2,0,0,2,0,0);
        c.clearRect(0,0,240,180);
        const pull = n.angle*Math.PI/180;
        c.translate(120,90);
        c.rotate(pull);
        c.scale(1+strain,1);
        c.rotate(-pull);
        c.translate(-120,-90);
        c.lineCap = "round";
        for (let i=0; i<fibers.length; i++) {
            const f = fibers[i], elastic = i%9===0;
            if (!elastic && i >= n.density*fibers.length) continue;
            const angle = elastic ? f.angle : model.orientation(f.angle,n.alignment);
            const taut = elastic || f.gap<n.broken ? 0 :
                model.recruitment(strain*Math.cos(angle-pull)**2,n.crimp);
            c.save();
            c.translate(f.x,f.y);
            c.rotate(angle);
            const amplitude = elastic ? 4 : 15*Math.sqrt(n.crimp)*(1-taut);
            const wave = x => amplitude*Math.sin(x/7+f.phase);
            c.beginPath();
            for (let x=-84; x<=84; x+=2) {
                if (!elastic && f.gap<n.broken && Math.abs(x)<14) c.moveTo(x,wave(x));
                else c.lineTo(x,wave(x));
            }
            c.lineWidth = elastic ? 2 : 3+f.ink*2;
            c.strokeStyle = "#09212f92";
            c.stroke();
            c.lineWidth *= .74;
            c.strokeStyle = elastic ? `rgba(77,238,210,${state.elastin})` :
                `rgba(255,${255-(109-85*f.ink)*(1-taut)},${255-(172-71*f.ink)*(1-taut)},${.81+.19*taut})`;
            c.stroke();
            if (!elastic) {
                c.lineWidth = .65;
                c.strokeStyle = "#ffeaccad";
                c.stroke();
            }
            if (f.bond<(elastic ? n.coupling*state.elastin : n.links)) {
                c.fillStyle = elastic ? "#9fffea" : "#ffeecc";
                c.fillRect(30,wave(30)-3,1.5,6);
            }
            c.restore();
        }
    }
    for (const key of keys) {
        const b = document.createElement("button");
        b.value = key;
        b.innerHTML = `<span>${model.arms[key]}</span><canvas width="480" height="360" aria-hidden="true"></canvas>
            <em></em><small></small><strong></strong>`;
        b.onclick = () => {selectArm(key); highlight();};
        el("Cards").append(b);
    }

    // Scrub the actual probe rows. Their spacing is uneven at load jumps and
    // when hold and recovery durations differ, so playback follows row time.
    const time = el("Time");
    let playback = null;
    function stop() {
        cancelAnimationFrame(playback);
        playback = null;
        el("Play").textContent = "Play load";
    }
    function frame() {
        const index = time.valueAsNumber;
        const r = results[0].probe.rows[index];
        const creep = context().protocol.mode==="creep";
        time.style.setProperty("--portion",pct(index/time.max));
        el("Clock").textContent = `${r.time.toFixed(1)} s / cycle ${r.cycle} / ${r.phase}`;
        results.forEach(({probe,state},i)=>{
            const b = el("Cards").children[i], {strain,stress} = probe.rows[index];
            sketch(b.querySelector("canvas"),state,strain);
            b.querySelector("em").textContent = creep ?
                `Strain ${pct(strain)}` : `Stress ${stress.toFixed(3)}`;
        });
    }
    time.oninput = () => {stop(); frame();};
    el("Play").onclick = () => {
        if (playback!==null) return stop();
        const history = results[0].probe.rows;
        const end = history[history.length-1].time;
        const start = performance.now();
        let index = time.valueAsNumber>=+time.max ? 0 : time.valueAsNumber;
        const from = history[index].time;
        el("Play").textContent = "Pause";
        function tick(now) {
            const t = from+(now-start)*end/Math.min(18000,end*1000);
            while (index+1<history.length && history[index+1].time<=t) index++;
            if (index!==time.valueAsNumber) {time.value=index; frame();}
            if (index+1<history.length) playback=requestAnimationFrame(tick);
            else stop();
        }
        playback=requestAnimationFrame(tick);
    };

    const inputs = [];
    function slider(host,key,label,min,max,step=1,unit="%") {
        const id = "fb-"+key, group = document.createElement("div");
        group.innerHTML = `<label class="sk-slider" for="${id}">${label}<output for="${id}"></output></label>
            <input id="${id}" type="range" min="${min}" max="${max}" step="${step}">`;
        el(host).append(group);
        const input = group.querySelector("input"), output = group.querySelector("output");
        const obj = () => host==="Sliders" ? settings[el("Side").value] : settings;
        const scale = key==="angle" ? 1 : 100;
        input.oninput = () => {
            obj()[key] = input.valueAsNumber/scale;
            if (key==="density") settings.added = Math.min(settings.added,1-settings.density);
            draw();
        };
        inputs.push(()=>{
            if (key==="added") {
                input.max = Math.round(100*(1-settings.density));
                input.disabled = input.max==="0";
            }
            const value = obj()[key]*scale;
            input.value = value;
            output.textContent = +value.toFixed(2)+unit;
            input.style.setProperty("--portion",`${100*(value-min)/(input.max-min || 1)}%`);
        });
    }
    slider("Amount","density","Starting density",5,100);
    slider("Amount","added","Added density",0,95,1," pp");
    for (const [key,label] of Object.entries(model.labels)) {
        const small = key==="turnover" || key==="crimp";
        slider("Sliders",key,label,0,small ? 20 : 100,small ? .5 : 1);
    }
    slider("Protocol","angle","Pull angle from X",0,90,5,"\u00b0");
    el("Side").onchange = draw;
    el("Drag").onchange = e => {settings.drag=e.target.checked; draw();};
    function presets() {
        return {repair:model.defaults().target,links:{...settings.start,links:1},
            join:{...settings.start,fragmentation:Math.max(0,settings.start.fragmentation-.1)},
            align:{...settings.start,alignment:.9},same:{...settings.start}};
    }
    for (const b of el("Presets").children) b.onclick = () => {
        settings.target = presets()[b.value];
        draw();
    };
    el("Match").onclick = () => {
        const {base,steps} = context();
        const match = model.match(settings,base,steps,.15);
        if (match!==null && match>=settings.density && match<=1) {
            settings.added = match-settings.density;
            draw();
        }
    };
    el("Reset").onclick = () => {
        Object.assign(settings,model.defaults());
        time.value = 0;
        el("Side").value = "target";
        el("Readout").value = "recovery";
        selectArm("structure");
        draw();
    };

    let results = [], contributions = [];
    function highlight() {
        const {arm} = context();
        for (const b of el("Cards").children) b.setAttribute("aria-pressed",b.value===arm);
        for (const cell of el("Results").querySelectorAll("td")) cell.classList.toggle("fb-current",cell.dataset.arm===arm);
        el("Selection").textContent = "Shared state: "+model.arms[arm];
    }

    function evaluate(config,arm) {
        const {base,steps,protocol,field} = context(), k = el("Readout").value;
        const state = model.tissue(config,arm,base,steps,protocol);
        const probe = ["recovery","residual"].includes(k) && Skin.probe(state,protocol,true);
        const fold = ["area","depth","texture"].includes(k) && Skin.folds(field,state,1);
        return metrics[k][2]({state,probe,fold});
    }

    for (const b of el("Analysis").children) b.onclick = () => {
        for (const tab of el("Analysis").children) tab.setAttribute("aria-pressed",tab===b);
        el("Drivers").hidden = b.value!=="drivers";
        el("Sweep").hidden = b.value!=="density";
        chart();
    };
    function drivers() {
        const [label,unit] = metrics[el("Readout").value];
        const fmt = v => {
            const digits = unit==="%" ? 2 : 3;
            const value = +v.toFixed(digits);
            return (value>0?"+":"")+value.toFixed(digits);
        };
        const setting = v => +((v*100).toFixed(1))+"%";
        const max = Math.max(1e-10,...contributions.map(d=>Math.abs(d.share)));
        el("Drivers").innerHTML = `<div><span>At fixed density</span><span>Contribution</span><span>Alone</span></div>`+
            contributions.map(({key,share,alone})=>`<div><span>${model.labels[key]}
                <small>${setting(settings.start[key])} &rarr; ${setting(settings.target[key])}</small></span>
                <span class="fb-axis"><i class="${share<0?"fb-negative":""}" style="width:${50*Math.abs(share)/max}%"></i></span>
                <b>${fmt(share)}</b><b>${fmt(alone)}</b></div>`).join("")+
            `<p>${label} changes in ${unit==="%"?"percentage points":unit==="mm"?"mm":"relative units"}. Contributions average across all edit orders and add up before rounding. &ldquo;Alone&rdquo; changes only that factor from baseline.</p>`;
    }
    function chart() {
        const k = el("Readout").value, [label,unit,get] = metrics[k];
        const [low,high] = model.range;
        const spec = [settings.density,settings.density+settings.added];
        const sweep = !el("Sweep").hidden;
        el("Unit").textContent = `${label} (${unit==="%" && !sweep?"pp":unit})`;
        el("Bounds").innerHTML = `${sweep?"Shaded: observed":"Observed"} thigh density range ${pct(low,0)}&ndash;${pct(high,0)}. `+
            (spec[0]<low-1e-9 || spec[1]>high+1e-9 ? "<strong>Selected density outside this range.</strong>" : "Effects are simulated.");
        if (!sweep) return;
        const svg = el("Plot"), w = Math.max(230,svg.clientWidth), h = 224;
        svg.setAttribute("viewBox",`0 0 ${w} ${h}`);
        const rates = [...new Set([settings.density,settings.density+settings.added,
            ...Array.from({length:20},(_,i)=>(i+1)/20)])].sort((a,b)=>a-b);
        const curves = ["structure","reference"].map(arm=>rates.map(density=>evaluate({...settings,density},arm)));
        const values = curves.flat(), min = Math.min(...values), max = Math.max(...values);
        const pad = Math.max(.004,(max-min)*.12,Math.abs(max)*.01);
        const lo = Math.max(0,min-pad), hi = max+pad;
        const X = d=>51+(w-70)*d, Y = v=>h-49-(h-68)*(v-lo)/(hi-lo);
        const ticks = Array.from({length:5},(_,i)=>i/4);
        svg.innerHTML = `<rect x="${X(low)}" y="18" width="${X(high)-X(low)}" height="${h-67}" fill="#edf5f3"/>` +
            ticks.map(t=>{
                const v = lo+t*(hi-lo);
                return `<path class="guide" d="M51 ${Y(v)}H${w-19}"/><text x="44" y="${Y(v)+4}" text-anchor="end">${v.toFixed(hi-lo>1 ? 1 : 3)}</text>
                    <text x="${X(t)}" y="${h-30}" text-anchor="middle">${100*t}</text>`;
            }).join("")+
            `<text x="${(w+30)/2}" text-anchor="middle" y="${h-6}">Collagen density (%)</text>`+
            spec.map(d=>`<path d="M${X(d)} 18V${h-49}" class="cursor"/>`).join("")+
            curves.map((values,i)=>`<polyline points="${values.map((v,j)=>`${X(rates[j])},${Y(v)}`).join(" ")}"
                stroke="${i?"#ad511f":"#087f76"}" stroke-width="2.6" ${i?'stroke-dasharray="6 5"':""}/>`).join("")+
            results.map(({state,arm},i)=>{
                const x = X(state.collagen), y = Y(get(results[i]));
                const mark = i<2 ? `<rect x="${x-5}" y="${y-5}" width="10" height="10" fill="#ad511f"/>`
                    : `<circle cx="${x}" cy="${y}" r="6" fill="#087f76"/>`;
                return `<g stroke="white" stroke-width="1.5">${mark}<title>${model.arms[arm]}: ${format(k,get(results[i]))}</title></g>`;
            }).join("");
    }

    function draw() {
        stop();
        const {base,steps,protocol,field,donor,pose} = context();
        results = model.compare(settings,base,steps,protocol,field);
        const progress = time.valueAsNumber/time.max;
        time.max = results[0].probe.rows.length-1;
        time.value = Math.round(progress*time.max);
        frame();
        inputs.forEach(sync=>sync());
        el("Drag").checked = settings.drag;
        const editing = el("Side").value;
        el("Presets").hidden = editing==="start";
        const options = presets();
        for (const b of el("Presets").children) {
            b.setAttribute("aria-pressed",Object.keys(model.labels).every(k=>options[b.value][k]===settings.target[k]));
        }
        const network = results[editing==="start"?0:2].state.network;
        el("Replaced").textContent = `${steps} steps: ${pct(network.exchanged)} exchanged at constant density. `+
            `${pct(network.broken)} still fragmented. Turnover scales with cell capacity.`;
        const key = el("Readout").value, [label,unit,get] = metrics[key];
        results.forEach((r,i)=>{
            const b = el("Cards").children[i];
            b.querySelector("small").textContent = pct(r.state.collagen)+" density";
            b.querySelector("strong").textContent = format(key,get(r));
        });
        contributions = model.drivers(settings,config=>evaluate(config,"structure"));
        drivers();
        chart();
        const [ref,more,shape] = results.map(get);
        const difference = n => {
            const delta = n-ref, digits = unit==="%" ? 2 : 3;
            return (delta>0?"+":"")+delta.toFixed(digits)+(unit==="%" ? " pp" : unit==="mm" ? " mm" : "");
        };
        el("Contrast").innerHTML = `${label} vs baseline: <strong>quantity ${difference(more)}</strong> at ${pct(results[1].state.collagen)} density; `+
            `<strong>architecture ${difference(shape)}</strong> at the original ${pct(settings.density)}.`;
        const match = model.match(settings,base,steps,.15);
        const feasible = match!==null && match>=settings.density && match<=1;
        el("Match").disabled = !feasible;
        el("Equal").textContent = feasible ?
            `At 15% strain, original fibers need ${pct(match,2)} density to match the edited network at ${pct(settings.density)}.` :
            match!==null && match<settings.density ? "The edited network is softer at 15% strain. Adding collagen cannot match it." :
            "Even at 100% density, the original network is softer at 15% strain. Try Reconnect only or rotate the pull.";
        el("Conditions").textContent = `${donor} / ${pose} \u00b7 ${protocol.cycles} cycles of ${protocol.mode} at ${pct(protocol.amplitude)} \u00b7 ${protocol.hold} s on / ${protocol.rest} s off`;
        el("Results").innerHTML = `<div class="sk-over"><table><thead><tr><th>Model</th>${keys.map(k=>`<th>${model.arms[k]}</th>`).join("")}</tr></thead>
            <tbody>${[["Density",r=>pct(r.state.collagen)],["Still fragmented",r=>pct(r.state.network.broken)],
                ["Taut fraction",r=>pct(r.state.network.recruited)],["Peak strain",r=>pct(r.probe.last.peak,2)],
                ...Object.entries(metrics).map(([k,[name,,read]])=>[name,r=>format(k,read(r))])]
                .map(([name,read])=>`<tr><th>${name}</th>${results.map(r=>`<td data-arm="${r.arm}">${read(r)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
        el("Context").textContent = (results.some(r=>r.probe.last.peak>.4 || r.state.network.referenceStrain>.4) ?
            "Large strain: linearized response may be unreliable. " : "")+
            "Select a network above to carry it into the other views. Stiffness uses the pull angle; the cheek and sag use fixed axes. Recovery is relative to peak strain, residual is relative to resting length. Taut fraction refers to the connected fibers at the secant strain.";
        highlight();
    }

    function rows() {
        const {base,steps,protocol,donor,pose,mesh,arm} = context();
        const metric = el("Readout").value;
        return results.map(r=>({
            model:"hypothetical_fiber_network",arm:r.arm,selected:r.arm===arm,steps,...protocol,
            elastin:base.elastin,hydration:base.hydration,cells:base.cells,...r.state.network,
            stiffness_at_15pct:metrics.stiffness[2](r),peak_strain:r.probe.last.peak,
            recovery:r.probe.last.recovery,residual_strain:r.probe.last.residual,
            retained:r.probe.retained,viscous_loss:r.probe.loss,fatigue_loss:r.probe.fatigueLoss,
            pose,participant:donor,frame:mesh.frame,mat_slot:mesh.trial,fold_area:r.fold.coverage,
            assumed_wavelength_mm:model.wavelength,modeled_depth_mm:metrics.depth[2](r),
            modeled_rms_mm:metrics.texture[2](r),angle_template:"S22_10pct",
            attribution_metric:metric,attribution_unit:metrics[metric][1]==="%"?"percentage_points":metrics[metric][1],
            ...Object.fromEntries(contributions.flatMap(d=>[
                ["contribution_"+d.key,r.arm==="structure"?d.share:""],
                ["alone_"+d.key,r.arm==="structure"?d.alone:""],
            ])),
            direction_doi:"10.1007/s10237-023-01813-3",pose_doi:"10.5281/zenodo.13939433",
        }));
    }
    return {settings,draw,chart,rows,sketch,stop};
}
