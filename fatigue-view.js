"use strict";

function createFatigueView(download,inspect) {
    const el = id=>document.getElementById("ft"+id);
    const {analyze,arms,region,change} = DermalFatigue;
    const {before,after,shape,ratio} = FatigueData;
    const [nx,ny,nz] = shape, size = nx*ny, {slab,doi} = TextureData;
    const labels = ["No repair","Quantity only","Architecture only","Both"];
    const colors = ["#536778","#b74f15","#00776c","#3455b1"];
    const dashes = ["6 4","2 4","","10 3 2 3"];
    const pct = (v,digits=1)=>(100*v).toFixed(digits)+"%";
    const sections = z=>`${z*slab+1}\u2013${(z+1)*slab}`;
    const checkpoints = [0,before,before+1,before+1+after];
    const slider = el("Step"), chart = el("Chart"), atlas = document.getElementById("stackAtlas");
    const image = document.createElement("canvas");
    image.width = image.height = 224;
    const ctx = image.getContext("2d");
    let experiment, threshold, step, selected = 2, id, timer, lastBand;
    const index = ()=>step.post===null ? 0 : selected;
    const field = ()=>step.fields[index()];
    const prior = ()=>step.post===null ? experiment.initial.stats.hot : experiment.damaged.stats.hot;
    const label = j=>step.post===null ? "Shared history" : labels[j];
    const middle = band=>slab*band+Math.floor((slab-1)/2);
    const phase = ()=>step.post===null ? (step.i===0?"Initial reference":`After ${step.i} fatigue cycles`) :
        step.post ? `${step.post} more cycle${step.post===1?"":"s"} after repair` : "Immediately after repair";
    const relative = f=>f.stats.stress/experiment.initial.stats.stress;
    function pause() {
        clearInterval(timer);
        timer = null;
        el("Play").textContent = "Play cycles";
    }
    function seek(i) {
        slider.value = i;
        step = experiment.steps[slider.valueAsNumber];
        draw();
    }
    function selectPeak() {
        id = field().stats.peak.id;
        draw();
    }
    function protocol() {
        pause();
        experiment = analyze(FatigueData,DermalMechanics,el("Axis").value,+el("Load").value);
        threshold = experiment.cutoff(+el("Cut").value);
        step = experiment.steps[slider.valueAsNumber];
        selectPeak();
    }
    slider.max = checkpoints[3];
    slider.value = checkpoints[2];
    slider.oninput = ()=>{ pause(); seek(slider.valueAsNumber); };
    el("Load").onchange = el("Axis").onchange = protocol;
    el("Cut").onchange = ()=>{
        threshold = experiment.cutoff(+el("Cut").value);
        draw();
    };
    el("Map").onchange = ()=>draw();
    for (let z=0; z<nz; z++) el("Band").add(new Option(sections(z),z));
    el("Band").onchange = ()=>{
        id = +el("Band").value*size+id%size;
        draw();
    };
    el("Play").onclick = ()=>{
        if (timer) return pause();
        if (step.i===checkpoints[3]) seek(0);
        el("Play").textContent = "Pause";
        timer = setInterval(()=>{
            seek(step.i+1);
            if (step.i===checkpoints[3]) pause();
        },650);
    };
    document.addEventListener("visibilitychange",()=>{ if (document.hidden) pause(); });
    for (const [i,b] of [...el("Jumps").children].entries()) {
        b.onclick = ()=>{ pause(); seek(checkpoints[i]); };
    }
    el("Peak").onclick = selectPeak;
    el("Volume").onclick = ()=>{
        pause();
        const f = field();
        inspect({axis:f.axis,strain:f.percent/100,section:middle(f.cells[id].z)+1,tile:id%size,
            fatigue:{field:f,arm:step.post===null?"shared":arms[selected],cycle:step.cycle,
                post:step.post,title:`${label(index())} \u00b7 ${phase()}`}});
    };
    const cards = labels.map((name,j)=>{
        const card = document.createElement("div");
        card.className = "ft-card";
        card.style.setProperty("--arm",colors[j]);
        card.innerHTML = `<button class="ft-title"></button><div class="ft-plane">
            <canvas width="224" height="224" aria-hidden="true"></canvas><div></div></div>
            <div class="ft-readout"></div>`;
        el("Cards").append(card);
        const title = card.firstChild, grid = card.querySelector(".ft-plane div");
        title.onclick = ()=>{ if (step.post!==null) selected = j; draw(); };
        for (let i=0; i<size; i++) {
            const b = document.createElement("button");
            b.onclick = ()=>{
                if (step.post!==null) selected = j;
                id = Math.floor(id/size)*size+i;
                draw();
            };
            b.onkeydown = e=>{
                const delta = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-nx,ArrowDown:nx}[e.key];
                if (!delta) return;
                e.preventDefault();
                const next = grid.children[i+delta];
                if (next) { next.click(); next.focus(); }
            };
            grid.append(b);
        }
        return {card,title,grid,context:card.querySelector("canvas").getContext("2d"),
            readout:card.lastElementChild};
    });
    const shared = document.createElement("div");
    shared.className = "ft-shared";
    el("Cards").append(shared);
    function maps() {
        const band = Math.floor(id/size), z = middle(band), mode = el("Map").value;
        if (atlas.naturalWidth && lastBand!==band) {
            ctx.drawImage(atlas,z%16*224,Math.floor(z/16)*224,224,224,0,0,224,224);
            lastBand = band;
        }
        el("Band").value = band;
        const load = field().percent/100;
        const limits = mode==="strain" ? [.75*load,1.25*load] : [0,mode==="mass" ? .50 : .30];
        const key = el("Key");
        key.innerHTML = mode==="change" ? '<span class="cleared">&minus; Cleared</span><span class="new">+ New</span>' :
            `${pct(limits[0],2)}<i></i>${pct(limits[1],2)}+`;
        key.classList.toggle("ft-loss",mode!=="strain");
        el("Threshold").textContent = `Ring = strain > ${pct(threshold,2)}`;
        shared.hidden = step.post!==null;
        if (!shared.hidden) {
            const r = field().stats;
            shared.innerHTML = `<span class="sk-kicker">One shared history</span>
                <h2>${pct(r.mass,2)} of starting mass remains</h2>
                <p>At each release, collagen families that stretched more lose more simulated mass. The next load is solved on the changed network.</p>
                <p>After cycle ${before}, all four strategies start from identical damage. Choose <b>Repair</b> to compare them before further loading.</p>`;
        }
        cards.forEach(({card,title,grid,context,readout},j)=>{
            const f = step.fields[j];
            card.hidden = !f;
            if (!f) return;
            const r = f.stats;
            card.classList.toggle("chosen",j===index());
            title.setAttribute("aria-pressed",j===index());
            title.innerHTML = `<b>${label(j)}</b><span>${r.hot.size} / ${f.cells.length} hot</span>`;
            context.drawImage(image,0,0);
            for (let i=0; i<size; i++) {
                const c = f.cells[band*size+i], b = grid.children[i];
                const value = mode==="strain"?c.strain:mode==="mass"?1-c.mass:c.tv;
                const t = Math.min(1,Math.max(0,(value-limits[0])/(limits[1]-limits[0])));
                const intensity = mode==="strain" ? Math.abs(2*t-1) : t;
                const color = mode==="strain" && t<.5 ? "32,141,222" : "255,107,34";
                const status = change(r.hot,prior(),c.id);
                const changes = mode==="change";
                b.style.backgroundColor = changes ? "" : `rgba(${color},${.86*intensity})`;
                b.className = changes ? status : "";
                b.textContent = changes && status==="cleared" ? "\u2212" : changes && status==="new" ? "+" : "";
                b.classList.toggle("hot",r.hot.has(c.id));
                b.setAttribute("aria-pressed",c.id===id);
                b.tabIndex = c.id===id?0:-1;
                b.title = `${label(j)} / ${region(c)}: ${pct(c.strain,2)} strain, ${pct(c.mass)} mass left, ${pct(c.tv)} direction shift, ${status}`;
                b.setAttribute("aria-label",b.title);
            }
            readout.innerHTML = `<span>Peak <b>${pct(r.peak.strain,2)}</b></span><span>Stress <b>${pct(relative(f))}</b></span>`;
        });
    }

    function details() {
        const f = field(), c = f.cells[id], s = f.stats;
        el("Location").textContent = `${label(index())} / ${region(c)} \u00b7 ${sections(c.z)}`;
        el("Local").innerHTML = [["Axial strain",pct(c.strain,2)],["Nominal stress",c.stress.toFixed(3)],
            ["Mass left",pct(c.mass)],["Direction shift",pct(c.tv)]]
            .map(([k,v])=>`<div>${k}<b>${v}</b></div>`).join("");
        const ref = step.post===null?experiment.initial:experiment.damaged;
        const compare = step.post===null?"start":"cycle 20 before repair";
        const status = {new:"New hotspot",cleared:"Hotspot cleared",retained:"Still a hotspot",below:"Below cutoff in both states"};
        el("Status").textContent = step.i===0 ? (s.hot.has(id)?"Initial hotspot":"Initially below cutoff") :
            `${status[change(s.hot,prior(),id)]} vs ${compare}`;
        const rows = step.fields.map((v,j)=>[label(j),v]);
        if (step.i>0) rows.unshift([step.post===null?"Start":"Before repair",ref]);
        el("Rows").innerHTML = rows.map(([k,v])=>{
            const r = v.stats;
            return `<tr ${v===f?'class="chosen"':""}><th>${k}</th>`+
                [r.hot.size,v===ref?"&mdash;":r.cleared,v===ref?"&mdash;":r.added,
                    pct(r.peak.strain,2),pct(r.p95,2),pct(relative(v)),pct(r.mass),pct(r.tv)]
                    .map(value=>`<td>${value}</td>`).join("")+"</tr>";
        }).join("");
        el("Basis").textContent = `Cleared and new compare the same 576 regions with ${compare}. `+
            "Direction shift measures the change in collagen orientation fractions from the scan. Nominal stress uses relative units.";
        const headline = el("Headline");
        if (step.post===null) {
            headline.textContent = `Shared history: ${s.hot.size} hotspots, ${pct(relative(f))} of the starting stress at the same displacement.`;
        } else {
            const [,q,a] = step.fields;
            const d = a.stats.hot.size-q.stats.hot.size;
            const difference = d===0 ? `Both single repairs have ${a.stats.hot.size} hotspots.` :
                `Architecture repair has ${Math.abs(d)} ${d<0?"fewer":"more"} hotspot${Math.abs(d)===1?"":"s"} than quantity repair.`;
            headline.textContent = `${difference} Mean stress is ${pct(relative(a))} vs ${pct(relative(q))} of the initial response. `+
                "Fewer hotspots need not mean better load bearing.";
        }
    }
    function metric(f) {
        const r = f.stats;
        return {hot:r.hot.size,peak:r.peak.strain*100,p95:r.p95*100,stress:relative(f)*100,
            mass:r.mass*100,tv:r.tv*100}[el("Metric").value];
    }
    function plot() {
        const w = chart.clientWidth;
        if (!w || !experiment) return;
        const {steps} = experiment;
        const values = steps.flatMap(s=>s.fields.map(metric));
        const count = el("Metric").value==="hot";
        const min = count?0:Math.floor(Math.min(...values)), max = Math.max(min+1,Math.ceil(Math.max(...values)));
        const interval = count ? Math.ceil((max-min)/4) : (max-min)/4;
        const x = i=>50+(w-68)*i/(steps.length-1);
        const y = value=>174-144*(value-min)/(4*interval);
        const line = (seq,j,color,dash)=>`<polyline stroke="${color}" stroke-width="2.6" stroke-dasharray="${dash}"
            points="${seq.map(s=>x(s.i)+","+y(metric(s.fields[j]))).join(" ")}"/>`;
        chart.setAttribute("viewBox",`0 0 ${w} 223`);
        chart.setAttribute("aria-label",`${el("Metric").selectedOptions[0].text}, ${phase()}: `+
            step.fields.map((f,j)=>`${label(j)} ${metric(f).toFixed(count?0:2)}`).join("; "));
        chart.innerHTML = Array.from({length:5},(_,i)=>{
            const v=min+i*interval;
            return `<path class="guide" d="M50 ${y(v)}H${w-18}"/><text x="43" y="${y(v)+4}" text-anchor="end">${+v.toFixed(2)}</text>`;
        }).join("")+`<rect x="${x(before)}" width="${x(before+1)-x(before)}" y="25" height="150" fill="#cde9e3"/>
            <text x="${x(before+.5)}" y="15" text-anchor="middle">Repair</text>`+
            [0,10,before,steps.length-1].map(i=>`<text x="${x(i)}" y="194" text-anchor="middle">${steps[i].cycle}</text>`).join("")+
            `<text x="${x((steps.length-1)/2)}" y="218" text-anchor="middle">Completed cycles</text>`+
            line(steps.slice(0,before+1),0,"#203844","none")+
            colors.map((color,j)=>line(steps.slice(before+1),j,color,dashes[j]||"none")).join("")+
            `<path class="cursor" d="M${x(step.i)} 22V174"/>`+
            step.fields.map((v,j)=>`<circle cx="${x(step.i)}" cy="${y(metric(v))}" r="${j===index()?5:3.5}" fill="${colors[j]}" stroke="white" stroke-width="1"/>`).join("");
    }
    el("Legend").innerHTML = labels.map((name,j)=>`<span><svg viewBox="0 0 26 10"><path d="M1 5H25" stroke="${colors[j]}" stroke-width="2.6" stroke-dasharray="${dashes[j]||"none"}"/></svg>${name}</span>`).join("");
    el("Metric").onchange = plot;
    chart.onclick = e=>{
        pause();
        const rect = chart.getBoundingClientRect();
        seek(Math.round((e.clientX-rect.left-50)/(rect.width-68)*checkpoints[3]));
    };
    new ResizeObserver(plot).observe(chart);
    function draw() {
        el("Phase").textContent = phase();
        el("StepLabel").textContent = step.post===null ? `${step.i} / ${before}` : `+${step.post} / ${after}`;
        slider.setAttribute("aria-valuetext",phase());
        slider.style.setProperty("--portion",pct(step.i/checkpoints[3]));
        [...el("Jumps").children].forEach((b,i)=>b.setAttribute("aria-pressed",step.i===checkpoints[i]));
        maps();
        details();
        plot();
    }
    function exportRows(local=false) {
        return (local?[step]:experiment.steps).flatMap(s=>s.fields.flatMap((f,j)=>{
            const r = f.stats;
            const base = {doi,model:"simulated_family_loss",axis:f.axis,peak_strain:f.percent/100,
                assumed_tpaf_ratio:ratio,onset:FatigueData.onset,scale:FatigueData.scale,rate:FatigueData.rate,
                stage:s.post===null?"shared":arms[j],completed_cycles:s.cycle,after_repair:s.post??"",
                hotspot_above_strain:threshold,comparison_cycle:s.post===null?0:before,
                hotspots:r.hot.size,cleared:r.cleared,new_hotspots:r.added,retained:r.retained,
                mean_mass_fraction:r.mass,mean_orientation_tv:r.tv,peak_local_strain:r.peak.strain,
                peak_patch:region(r.peak),peak_first_section:r.peak.z*slab+1,p95_strain:r.p95,
                mean_nominal_stress:r.stress,stress_fraction_of_initial:relative(f),
                mean_energy_density:f.energy,min_J:f.minJ,max_J:f.maxJ,force_residual:f.residual};
            if (!local) return [base];
            const reference = s.post===null?experiment.initial:experiment.damaged;
            return f.cells.map(c=>({...base,patch:region(c),section_start:c.z*slab+1,section_end:(c.z+1)*slab,
                selected:c.id===id,local_strain:c.strain,local_stress:c.stress,local_mass:c.mass,local_tv:c.tv,
                hotspot:r.hot.has(c.id),was_hot:reference.stats.hot.has(c.id),
                change:change(r.hot,reference.stats.hot,c.id)}));
        }));
    }
    el("Export").onclick = ()=>download(exportRows(true),"rheos-fatigue-regions.csv");
    atlas.addEventListener("load",()=>{ if (experiment) maps(); });
    return {pause,exportRows,show() { if (!experiment) protocol(); else draw(); }};
}
