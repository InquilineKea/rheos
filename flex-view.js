"use strict";

function createFlexView(download) {
    const data = FlexData, model = Flexibility;
    const el = id=>document.getElementById("fx"+id);
    const atlas = document.getElementById("stackAtlas"), fit = data.fit;
    const validation = model.calibration(data);
    const pct = (v,n=1)=>(v*100).toFixed(n)+"%";
    const names = ["Reference","Edited"];
    const colors = ["#11776f","#b34d17","#4057ac"];
    const masks = ["Fragment","Slip","Links"];
    const settings = ["Ramp","Hold","Rest","Cycles"];
    const time = el("Time"), graph = el("Graph"), metric = el("Metric");
    const amplitude = el("Amplitude"), shape = el("Shape");
    let active = false, images, frame, wave, plot, results, geometries;
    let axis, mode, state, rank, options;
    const camera = SkinScenes.orbit(el("Scene"),[.47,.6],live);
    const modeCamera = SkinScenes.orbit(el("ModeScene"),[.47,.62],drawMode);
    function loadAtlas() {
        if (!active || !atlas.naturalWidth || images) return;
        images = flexTextures(atlas);
        live();
        drawMode();
    }
    atlas.addEventListener("load",loadAtlas);
    function portion(input) {
        input.style.setProperty("--portion",pct((+input.value-input.min)/(input.max-input.min)));
    }
    function buttons(group,value) {
        for (const b of el(group).children) b.setAttribute("aria-pressed",b.value===String(value));
    }
    function table(target,rows) {
        el(target).innerHTML = [["",...names],...rows].map(row=>
            `<div>${row.map(v=>`<span>${v}</span>`).join("")}</div>`).join("");
    }
    function chart(svg,series,xTitle,yTitle,xMax,yMax) {
        const w = svg.clientWidth, h = svg.clientHeight;
        if (!w || !h) return;
        const left = 43, right = w-18, bottom = h-48, top = 36;
        const X = v=>left+v/xMax*(right-left), Y = v=>bottom-v/yMax*(bottom-top);
        const ticks = Array.from({length:5},(_,i)=>i/4);
        const text = v=>Number(v.toFixed(2));
        svg.setAttribute("viewBox",`0 0 ${w} ${h}`);
        svg.innerHTML = `<text x="${left}" y="14">${yTitle}</text>`+
            ticks.map(t=>`<path class="guide" d="M${left} ${Y(t*yMax)}H${right}"/>
                <text x="${left-7}" y="${Y(t*yMax)+4}" text-anchor="end">${text(t*yMax)}</text>
                <text x="${X(t*xMax)}" y="${bottom+19}" text-anchor="middle">${text(t*xMax)}</text>`).join("")+
            `<text x="${(left+right)/2}" y="${h-4}" text-anchor="middle">${xTitle}</text>`+
            series.map((points,j)=>`<polyline stroke="${colors[j]}" stroke-width="${j===1?2.6:2.2}"
                stroke-dasharray="${["6 4","none","2 4"][j]}" points="${
                    points.map(([x,y])=>`${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join(" ")}"/>`).join("");
        return {X,Y,left,right};
    }
    const measures = {
        force:["Equivalent force (N)",r=>r.force],
        strain:["Grip strain (%)",r=>r.strain*100],
        loop:["Equivalent force (N)",r=>r.force],
        peak:["Max cell strain (%)",r=>r.peak*100],
        storage:["Energy (mJ equiv.)",r=>r.storage],
        dissipation:["Dissipated (mJ equiv.)",r=>r.dissipation],
        recruited:["Recruited (%)",r=>100*r.recruited],
    };
    function drawGraph() {
        if (!active || !results) return;
        const kind = metric.value, isLoop = kind==="loop", prior = kind==="conditioning";
        const components = kind==="components";
        const legend = components?["Collagen","Elastic fibers","Matrix + links"]:prior?["Start","All damage"]:names;
        el("Legend").innerHTML = legend.map(v=>`<span>${v}</span>`).join("");
        if (components) {
            const {path} = results[state];
            const series = ["collagen","recoil","other"].map(key=>path.rows.map((r,i)=>{
                const part = key==="other" ? r.force-r.collagen-r.recoil : r[key];
                return [100*(i+1)*data.step,100*part/r.force];
            }));
            chart(graph,series,"Grip strain (%)","Reaction share (%)",30,100);
            plot = null;
            graph.style.cursor = "default";
            el("Note").textContent = `${names[state]}: axial reaction before relaxation at 12 gripped equilibria. `+
                "Shares are model estimates, not isolated constituent measurements. Above 20% is extrapolation.";
            return;
        }
        const history = data.history[axis==="x"?0:1];
        const [unit,Y] = measures[kind] || ["Peak reaction (%)"];
        const X = isLoop?r=>100*r.strain:r=>r.time;
        const series = prior ? [history.map((_,i)=>[i,100]),history.map(([v],i)=>[i,100*v/history[0][0]])] :
            results.map(({rows})=>{
                const stride = Math.ceil(rows.length/1400);
                return rows.filter((r,i)=>i%stride===0 || rows[i+1]?.phase!==r.phase).map(r=>[X(r),Y(r)]);
            });
        const xmax = Math.max(...series.flat().map(p=>p[0]));
        const ymax = Math.max(.01,...series.flat().map(p=>p[1]));
        const rounded = Math.ceil(ymax*4)/4;
        const layout = chart(graph,series,prior?"Conditioning cycles":isLoop?"Grip strain (%)":"Time (s)",
            unit,isLoop?Math.ceil(xmax):xmax,rounded);
        plot = null;
        if (layout && !prior) {
            graph.insertAdjacentHTML("beforeend",colors.slice(0,2).map(color=>
                `<circle r="4.5" fill="${color}" stroke="white" stroke-width="1.4"/>`).join(""));
            plot = {...layout,Xval:X,Yval:Y,dots:graph.querySelectorAll("circle")};
        }
        const notes = {
            force:"Displacement holds reveal stress relaxation. In force control the traces coincide by design.",
            strain:"A force hold reveals creep. Displacement control prescribes the same first ramp and hold for both states.",
            loop:"Loop area is net work for a closed cycle. If recovery is incomplete, some work remains stored.",
            peak:"Maximum element-average axial strain interpolated between gripped equilibria, not a failure threshold.",
            storage:"Recoverable energy includes both elastic storage and memory in the two relaxation branches.",
            dissipation:"Cumulative external work minus stored energy. These are estimates for the equivalent test geometry.",
            recruited:"Share of connected collagen past its local slack length. Elastin-like springs have no slack.",
            conditioning:"Separate conditioning history: 20 releases, all damage mechanisms on, at 20% extension. The horizontal line is the undamaged reaction. Test settings do not change this prior exposure.",
        };
        el("Note").textContent = notes[kind];
        graph.style.cursor = prior || isLoop?"default":"crosshair";
    }
    function live() {
        if (!active || !results) return;
        const i = time.valueAsNumber, row = results[state].rows[i];
        if (!row) return;
        portion(time);
        el("Clock").textContent = row.time.toFixed(2)+" s";
        time.setAttribute("aria-valuetext",`${row.phase}, ${row.time.toFixed(2)} seconds`);
        el("Phase").textContent = row.cycle?`Cycle ${row.cycle} \u00b7 ${row.phase}`:"Unloaded";
        el("Live").innerHTML = [["Grip strain",pct(row.strain,2)],["Force (equiv.)",row.force.toFixed(2)+" N"],
            ["Recruited",pct(row.recruited)],["Cell peak",pct(row.peak)]]
            .map(([k,v])=>`<div>${k}<strong>${v}</strong></div>`).join("");
        if (plot) plot.dots.forEach((dot,j)=>{
            const r = results[j].rows[i];
            dot.setAttribute("cx",plot.X(plot.Xval(r)));
            dot.setAttribute("cy",plot.Y(plot.Yval(r)));
        });
        if (images) flexScene(el("Scene"),images,geometries[state](row.strain),camera.angles,axis);
    }
    function outcome() {
        const byForce = mode==="force";
        const row = (label,fn)=>[label,...results.map(r=>fn(r.last,r))];
        el("Outcome").textContent = byForce?"Creep & free recovery":"Relaxation & free recovery";
        table("Results",[
            row(byForce?"Ramp strain":"Ramp force",c=>byForce?pct(c.ramp.strain,2):c.ramp.force.toFixed(2)+" N"),
            row(byForce?"Hold strain":"Hold force",c=>byForce?pct(c.hold.strain,2):c.hold.force.toFixed(2)+" N"),
            row("After release",c=>pct(c.release.strain,2)),
            row("Residual strain",c=>pct(c.rest.strain,2)),
            row("Recovered",c=>pct(c.recovered)),
            row("Recruited at hold",c=>pct(c.hold.recruited)),
            row("Cycle loss",({rest},r)=>(rest.dissipation-(r.cycles.at(-2)?.rest.dissipation??0)).toFixed(2)+" mJ"),
        ]);
        const edited = results[1].path;
        el("Limit").hidden = results.every(r=>r.cycles.every(c=>c.hold.strain<=.20));
        el("Damage").innerHTML = `<b>100% mass retained</b> &middot; ${pct(edited.connected)} connected<br>`+
            `Added slack ${pct(edited.slip,2)} &middot; constraint ${edited.restraint.toFixed(3)}`;
    }
    function drawMode() {
        if (!active || !results) return;
        const mag = shape.valueAsNumber/100, e = data.probe*data.step;
        portion(shape);
        el("ShapeValue").textContent = shape.value+"%";
        el("ModeTitle").textContent = `${names[state]} \u00b7 mode ${rank+1}`;
        if (images) flexScene(el("ModeScene"),images,geometries[state](e,rank,70*mag),
            modeCamera.angles,axis,geometries[state](e));
    }
    function spectrum() {
        const pair = results.map(r=>model.spectrum(r.path));
        const max = Math.max(...pair.map(s=>1/s.values[0]));
        el("ModeName").textContent = `Mode ${rank+1} of ${pair[0].values.length}`;
        const container = el("Spectrum");
        if (!container.children.length) {
            pair[0].values.forEach((_,i)=>{
                const b = document.createElement("button");
                b.onclick = ()=>{ rank = i; spectrum(); };
                container.append(b);
            });
        }
        [...container.children].forEach((b,i)=>{
            b.title = `Mode ${i+1}: `+pair.map((s,j)=>`${names[j]} ${(1/s.values[i]).toFixed(4)}`).join(", ");
            b.setAttribute("aria-label",b.title);
            b.setAttribute("aria-pressed",rank===i);
            b.innerHTML = pair.map(s=>`<i style="height:${pct(1/s.values[i]/max)}"></i>`).join("")+`<span>${i+1}</span>`;
        });
        table("ModeStats",[["Mode stiffness",...pair.map(s=>s.values[rank].toFixed(2))],
            ["Compliance share",...pair.map(s=>pct(s.shares[rank]))],
            ["Sum compliance",...pair.map(s=>s.compliance.toFixed(3))],
            ["Effective count",...pair.map(s=>s.effective.toFixed(2))]]);
        drawMode();
    }
    function calibration() {
        if (!active) return;
        const curves = [fit.train,validation.prediction,fit.test];
        chart(el("Fit"),curves.map(a=>fit.time.map((t,i)=>[t,a[i]])),"Time (s)","Force (N)",34,5);
        const [,g1,g2,t1,t2] = fit.prony;
        const [kc,ke,lo,width] = fit.params;
        el("Calibration").innerHTML = `<p><b>${t1.toFixed(2)} s and ${t2.toFixed(2)} s</b> relaxation times. `+
            `Transient shares ${pct(g1)} and ${pct(g2)}. The remaining ${pct(1-g1-g2)} persists at equilibrium.</p>`+
            `<p>The selected model recruits collagen over ${pct(lo,0)} to ${pct(lo+width,0)} fiber extension. `+
            `Relative collagen and elastic-fiber weights ${kc} and ${ke} are at the upper edge of the tested grid.</p>`+
            `<p><b>Held-out mean absolute error: ${validation.mae.toFixed(3)} N</b> vs ${validation.nullMae.toFixed(3)} N `+
            `for reusing the training mean. No meaningful predictive advantage in this small split.</p>`;
    }
    function stopTest() {
        cancelAnimationFrame(frame);
        frame = 0;
        el("Play").textContent = "Play test";
    }
    function stopWave() {
        cancelAnimationFrame(wave);
        wave = 0;
        el("Oscillate").textContent = "Animate mode";
    }
    function pause() { stopTest(); stopWave(); }
    function run() {
        pause();
        const mask = masks.reduce((m,key,i)=>m+(el(key).checked?1<<i:0),0);
        const elastic = +el("Elastin").checked;
        const memory = el("Memory").checked;
        const study = memory?data:{...data,fit:{...fit,prony:[fit.prony[0],0,0,1,1]}};
        options = {...model.protocol,mode};
        for (const key of settings) options[key.toLowerCase()] = +el(key).value;
        const imposed = mode==="extension";
        if (imposed) options.strain = +amplitude.value/100;
        else options.force = +amplitude.value;
        buttons("Axis",axis);
        buttons("Control",mode);
        buttons("State",state);
        buttons("ModeState",state);
        el("InputName").textContent = imposed?"Grip displacement":"Target force (equivalent)";
        el("Value").textContent = imposed?`${pct(options.strain,0)} / ${(model.gap*options.strain).toFixed(1)} mm`:options.force.toFixed(2)+" N";
        portion(amplitude);
        results = [model.select(data,axis,0,1),model.select(data,axis,mask,elastic)].map(c=>model.simulate(study,c,options));
        geometries = results.map(r=>model.geometry(data,r.path));
        time.max = results[0].rows.length-1;
        time.value = results[0].rows.indexOf(results[0].last.hold);
        outcome();
        spectrum();
        drawGraph();
        live();
    }
    function control(kind) {
        mode = kind;
        const force = kind==="force";
        Object.assign(amplitude,force?{min:.1,max:1,step:.05,value:.6}:{min:5,max:25,step:1,value:20});
        metric.value = force?"strain":"force";
        run();
    }
    function reset() {
        state = 1;
        rank = 0;
        axis = "y";
        for (const key of [...masks,"Elastin","Memory"]) el(key).checked = true;
        for (const key of settings) el(key).value = model.protocol[key.toLowerCase()];
        shape.value = 80;
        camera.reset();
        modeCamera.reset();
        control("extension");
    }
    for (const b of el("Control").children) b.onclick = ()=>control(b.value);
    for (const b of el("Axis").children) b.onclick = ()=>{ axis = b.value; run(); };
    for (const b of document.querySelectorAll("#fxState button,#fxModeState button")) b.onclick = ()=>{
        state = +b.value;
        buttons("State",state);
        buttons("ModeState",state);
        if (metric.value==="components") drawGraph();
        live();
        drawMode();
    };
    for (const key of [...masks,...settings,"Elastin","Memory"]) el(key).onchange = run;
    amplitude.oninput = run;
    el("Reset").onclick = reset;
    el("Restore").onclick = ()=>{
        masks.forEach(key=>el(key).checked=false);
        el("Elastin").checked = true;
        run();
    };
    el("Play").onclick = ()=>{
        if (frame) return stopTest();
        const start = performance.now();
        const from = time.valueAsNumber>=time.max || time.valueAsNumber===results[0].rows.indexOf(results[0].last.hold) ? 0 : time.valueAsNumber;
        el("Play").textContent = "Pause test";
        function tick(now) {
            time.value = Math.min(+time.max,Math.round(from+(now-start)*time.max/14000));
            live();
            if (time.value===time.max) stopTest();
            else frame = requestAnimationFrame(tick);
        }
        frame = requestAnimationFrame(tick);
    };
    el("Oscillate").onclick = ()=>{
        if (wave) return stopWave();
        el("Oscillate").textContent = "Pause mode";
        const start = performance.now();
        function tick(now) {
            shape.value = Math.round(100*Math.sin((now-start)/600));
            drawMode();
            wave = requestAnimationFrame(tick);
        }
        wave = requestAnimationFrame(tick);
    };
    shape.oninput = ()=>{ stopWave(); drawMode(); };
    time.oninput = ()=>{ stopTest(); live(); };
    for (const [i,b] of [...el("Jumps").children].entries()) b.onclick = ()=>{
        stopTest();
        const r = results[0];
        time.value = i?r.rows.indexOf(r.last[["","ramp","hold","release","rest"][i]]):0;
        live();
    };
    metric.onchange = ()=>{ drawGraph(); live(); };
    graph.onclick = ev=>{
        if (!plot || metric.value==="loop") return;
        stopTest();
        const x = ev.clientX-graph.getBoundingClientRect().left;
        time.value = Math.round((x-plot.left)/(plot.right-plot.left)*time.max);
        live();
    };
    const redraw = ()=>{ if (active) { drawGraph(); live(); drawMode(); calibration(); } };
    const resize = new ResizeObserver(redraw);
    for (const key of ["Graph","Scene","ModeScene","Fit"]) resize.observe(el(key));
    document.addEventListener("visibilitychange",()=>{ if (document.hidden) pause(); });

    function metadata(path,j) {
        return {state:names[j],axis:path.axis,fragmented:!!(path.mask&1),sliding:!!(path.mask&2),
            crosslinks:!!(path.mask&4),elastin:!!path.elastic,mass:path.mass,connected:path.connected,
            added_slack:path.slip,constraint:path.restraint,atlas_doi:TextureData.doi};
    }
    function exportRows() {
        return results.flatMap(({path,rows,curve},j)=>{
            const common = {...metadata(path,j),mode,ramp_s:options.ramp,hold_s:options.hold,
                release_s:options.release,rest_s:options.rest,memory:el("Memory").checked,
                calibration_doi:"10.1098/rsos.231712",gap_mm:model.gap};
            return rows.map(r=>({...common,cycle:r.cycle,phase:r.phase,t_s:r.time,grip_strain:r.strain,
                force_equiv_N:r.force,peak_cell_strain:r.peak,recruited:r.recruited,
                elastic_reaction_rel:curve.value(r.strain,"force"),
                collagen_reaction_rel:curve.value(r.strain,"collagen"),
                elastin_reaction_rel:curve.value(r.strain,"recoil"),
                work_equiv_mJ:r.work,stored_equiv_mJ:r.storage,dissipated_equiv_mJ:r.dissipation}));
        });
    }
    el("ExportModes").onclick = ()=>download(results.flatMap(({path},j)=>{
        const m = model.spectrum(path);
        return m.values.map((v,i)=>({...metadata(path,j),probe_strain:data.probe*data.step,
            rank:i+1,relative_stiffness:v,compliance:1/v,compliance_share:m.shares[i],
            effective_count:m.effective,max_eigen_residual:path.modes.error}));
    }),"rheos-gripped-modes.csv");
    el("ExportFit").onclick = ()=>download(fit.time.map((t,i)=>({doi:"10.1098/rsos.231712",
        t_s:t,displacement_mm:Math.min(4,t),train_mean_N:fit.train[i],test_mean_N:fit.test[i],
        prediction_N:validation.prediction[i],held_out_mae_N:validation.mae,baseline_mae_N:validation.nullMae,
        fast_s:fit.prony[3],slow_s:fit.prony[4],fast_share:fit.prony[1],slow_share:fit.prony[2]})),
    "rheos-human-relaxation.csv");
    return {pause,exportRows,show() {
        active = true;
        if (!results) reset();
        loadAtlas();
        redraw();
    },hide() { active=false; pause(); }};
}
