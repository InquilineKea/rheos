"use strict";

function createMechanicsView(inspector,download,refresh) {
    const el = key=>document.getElementById("mech"+key);
    const [nx,ny,nz] = MechanicsData.shape;
    const {slab,doi} = TextureData, plane = nx*ny;
    const name = c=>String.fromCharCode(65+c.x)+(c.y+1);
    const sections = band=>`${band*slab+1}\u2013${(band+1)*slab}`;
    const pct = x=>(100*x).toFixed(2)+"%";
    const jump = c=>inspector.select(c.id%plane,c.z*slab+Math.floor((slab-1)/2));
    let result, band, tile, pinned;

    for (const {tpafRatio:r} of MechanicsData.cases) {
        el("Weight").add(new Option(r ? r.toFixed(2) : "0 (off)",r));
    }
    el("Weight").value = "0.25";
    el("Weight").onchange = refresh;
    for (let i=0; i<nz; i++) el("Band").add(new Option(sections(i),i));
    el("Band").onchange = ()=>inspector.select(inspector.tile,+el("Band").value*slab+Math.floor((slab-1)/2));
    for (let i=0; i<plane; i++) {
        const b = document.createElement("button");
        b.onclick = ()=>inspector.select(i);
        el("Map").append(b);
    }
    el("Locate").onclick = ()=>document.getElementById("stackStage").scrollIntoView({block:"center"});
    el("Jump").onclick = ()=>el("Lab").scrollIntoView({block:"center"});
    el("Peak").onclick = ()=>jump(result.peak);
    el("Low").onclick = ()=>jump(result.low);
    el("Export").onclick = ()=>{
        const r = result;
        const rows = r.cells.map(c=>({
            doi,model:pinned?"simulated_family_loss":"image_based_fem",pull_axis:r.axis,applied_strain:r.percent/100,
            ...(pinned?{stage:pinned.arm,completed_cycles:pinned.cycle,after_repair:pinned.post??"",
                mass_fraction:c.mass,orientation_tv:c.tv}:{}),
            region:name(c),section_start:c.z*slab+1,section_end:(c.z+1)*slab,
            selected:c.z===band && (tile===null || c.id%plane===tile),
            axial_strain:c.strain,nominal_axial_stress_relative:c.stress,energy_density_relative:c.energy,
            delta_x_um:c.center[0],delta_y_um:c.center[1],delta_z_um:c.center[2],
            ...Object.fromEntries(c.F.map((v,i)=>[`F${1+Math.floor(i/3)}${i%3+1}`,v])),
            uniform_mean_energy:r.uniformEnergy,equilibrium_mean_energy:r.energy,
            min_gauss_J:r.minJ,max_gauss_J:r.maxJ,relative_force_residual:r.residual,
            assumed_tpaf_ratio:r.ratio,
        }));
        download(rows,`rheos-mechanics-${r.axis}-${r.percent}pct-weight-${r.ratio}.csv`);
    };

    function color(c) {
        const delta = result.percent ? 100*c.strain/result.percent-1 : 0;
        const t = Math.min(1,Math.abs(delta)/.25);
        const rgb = (delta<0?[25,105,158]:[186,72,18]).map((v,i)=>Math.round([239,245,243][i]*(1-t)+v*t));
        return {fill:`rgb(${rgb.join(",")})`,ink:t>.76?"white":"#102732",opacity:.08+.63*t};
    }
    function draw() {
        const {axis,low,peak,percent,residual,maxShift,minJ,maxJ} = result;
        const cells = result.cells.slice(band*plane,(band+1)*plane);
        el("Intro").textContent = percent ? `Simulated ${axis.toUpperCase()} strain across 576 regions: ${pct(low.strain)} to ${pct(peak.strain)}.` :
            "All 576 regions are at their scanned positions.";
        el("Band").value = band;
        el("Axis").textContent = `Strain along ${axis.toUpperCase()} (%)`;
        el("Summary").innerHTML = `At <strong>${percent}% ${axis.toUpperCase()} stretch</strong>, local axial strain `+
            (percent ? `ranges from <strong>${pct(low.strain)}</strong> to <strong>${pct(peak.strain)}</strong> across all 576 regions.` :
                "is zero in every region.");
        for (const [key,c,label] of [["Low",low,"Lowest"],["Peak",peak,"Highest"]]) {
            const b = el(key);
            b.disabled = !percent;
            b.innerHTML = `<span>${label} &middot; ${pct(c.strain)}</span>${percent?`Jump to ${name(c)} / ${sections(c.z)}`:"No added load"}`;
        }
        [...el("Map").children].forEach((b,i)=>{
            const c = cells[i], {fill,ink} = color(c);
            b.style.background = fill;
            b.style.color = ink;
            b.title = `${name(c)}: ${pct(c.strain)} axial strain`;
            b.setAttribute("aria-label",b.title);
            b.setAttribute("aria-pressed",tile===i);
            b.innerHTML = `<small>${name(c)}</small>${(100*c.strain).toFixed(1)}`;
        });
        el("Key").textContent = percent ?
            `White = ${percent}% uniform strain. Blue is below it, orange above. Colors saturate at ${pct(.0075*percent)} and ${pct(.0125*percent)}.` :
            "Add stretch to compare the modeled regions.";
        const selected = tile===null ? cells : [cells[tile]];
        const mean = key=>selected.reduce((s,c)=>s+c[key],0)/selected.length;
        el("Location").textContent = `${tile===null?"Band mean":"Patch "+name(cells[tile])} / ${sections(band)}`;
        el("Numbers").innerHTML = [["Axial strain",pct(mean("strain"))],
            ["Nominal stress",mean("stress").toFixed(3)],["Stored energy",mean("energy").toFixed(4)]]
            .map(([label,value])=>`<div><span>${label}</span><b>${value}</b></div>`).join("");
        el("Energy").textContent = `Stress and energy density use relative units. `+
            (percent ? `Allowing local motion lowers mean stored energy by ${pct(1-result.energy/result.uniformEnergy)} at the same imposed stretch.` : "");
        el("Checks").textContent = `Across the mesh: maximum shift from uniform ${maxShift.toFixed(2)} \u00b5m, `+
            `local volume ratio ${minJ.toFixed(3)}\u2013${maxJ.toFixed(3)}, relative force residual ${residual.toExponential(1)}.`;
    }

    function update(axis,percent,section,snapshot) {
        const next = Math.floor(section/slab);
        const ratio = +el("Weight").value;
        const changed = result?.axis!==axis || result.percent!==percent || result.ratio!==ratio || pinned!==snapshot;
        pinned = snapshot;
        if (changed) result = pinned?.field ?? DermalMechanics.field(MechanicsData,axis,percent,ratio);
        if (changed || band!==next || tile!==inspector.tile) {
            band = next;
            tile = inspector.tile;
            draw();
        }
        return result;
    }

    function setActive(on) {
        el("Lab").hidden = el("Jump").hidden = !on;
        if (!on) {
            result = null;
            el("Intro").textContent = "Compare the original scan with a uniform stretch, or select Image-based for local mechanics.";
        }
    }

    // Project the actual shared element corners on the material cut, not a
    // regular grid painted over a deformed image.
    function overlay(z,project) {
        const points = Array.from({length:(nx+1)*(ny+1)},(_,i)=>{
            const q = result.forward((i%(nx+1))/nx,Math.floor(i/(nx+1))/ny,z);
            return project(q).map(v=>v.toFixed(2)).join(",");
        });
        const paths = [];
        let selected = "";
        for (let i=0; i<plane; i++) {
            const n = i+Math.floor(i/nx);
            const d = `M${points[n]}L${points[n+1]}L${points[n+nx+2]}L${points[n+nx+1]}Z`;
            if (i===tile) selected=`<path class="stack-patch" d="${d}"/>`;
            if (el("Overlay").checked) {
                const {fill,opacity} = color(result.cells[band*plane+i]);
                paths.push(`<path d="${d}" fill="${fill}" fill-opacity="${opacity}"/>`);
            }
        }
        return `<g class="mech-overlay">${paths.join("")}</g>${selected}`;
    }
    return {update,overlay,setActive};
}
