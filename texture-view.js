"use strict";

function createTextureView(atlas, plane, seek) {
    const el = id=>document.getElementById("tex"+id);
    const {slabs,grid,slab,doi} = TextureData;
    const side = plane.width, count = slabs.length*slab;
    const analyze = DermalTexture.analyze(TextureData,Collagen.skinStretch);
    const name = i=>i===null ? "Whole field" : String.fromCharCode(65+i%grid)+(1+Math.floor(i/grid));
    const pct = v=>(v*100).toFixed(1)+"%";
    const signed = (v,n)=>(v>0?"+":"")+v.toFixed(n);
    const bounds = ()=>DermalTexture.bounds(tile,grid,side);
    // Use the preview's software canvas path on all three planes so JPEG
    // color conversion does not round differently between GPU and CPU draws.
    const context = canvas=>canvas.getContext("2d",{willReadFrequently:true});
    const face = context(el("Face")), svg = el("Profile");
    let index = 0, axis = "x", strain = 0, tile = null, metric = "scan";
    let profile = analyze(tile,axis,strain);
    let lastTile, lastIndex, lastAxis, lastStrain;

    function select(next,section=index) {
        tile = next;
        seek(Math.min(count-1,Math.max(0,section)));
    }
    for (let i=0; i<grid*grid; i++) {
        const b = document.createElement("button");
        b.setAttribute("aria-label","Patch "+name(i));
        b.onclick = ()=>select(i);
        el("Grid").append(b);
    }
    el("Whole").onclick = ()=>select(null);
    el("Return").onclick = ()=>document.getElementById("stackStage").scrollIntoView({block:"center"});
    function heatmap() {
        const on = el("Heat").checked;
        el("HeatKey").hidden = !on;
        el("MapTitle").textContent = on ? "XY \u00b7 Excess agreement" : "XY \u00b7 Original section";
        [...el("Grid").children].forEach((b,i)=>{
            const {same,independent} = slabs[band()][i].pair;
            const delta = same-independent;
            const magnitude = Math.min(1,Math.abs(delta)/.32);
            const label = signed(+delta.toFixed(3),3);
            const hue = delta>=0?174:24;
            const title = `Patch ${name(i)}: ${label} excess agreement`;
            b.title = title;
            b.setAttribute("aria-label",on ? title : `Patch ${name(i)}`);
            b.style.backgroundColor = on ? `hsl(${hue} 61% ${95-68*magnitude}%)` : "";
            b.style.color = on ? (magnitude>.75?"white":"#102b35") : "";
            b.textContent = on ? label.replace("0.",".") : "";
        });
    }
    el("Heat").onchange = heatmap;

    // Assemble true orthogonal cuts from individual rows or columns, rather
    // than extruding the current XY section through depth.
    function cut(canvas,vertical,coordinate) {
        const ctx = context(canvas);
        ctx.imageSmoothingEnabled = false;
        if (vertical) ctx.setTransform(0,1,1,0,0,0);
        for (let z=0; z<count; z++) {
            const x = z%16*side, y = Math.floor(z/16)*side;
            if (vertical) ctx.drawImage(atlas,x+coordinate,y,1,side,z,0,1,side);
            else ctx.drawImage(atlas,x,y+coordinate,side,1,0,z,side,1);
        }
    }
    const centers = ()=> {
        const [x0,y0,x1,y1] = bounds();
        return [Math.floor((x0+x1)/2),Math.floor((y0+y1)/2)];
    };
    for (const [i,canvas] of [el("XZ"),el("YZ")].entries()) {
        function jump(cell,z) {
            const cells = centers().map(c=>Math.floor(c*grid/side));
            cells[i] = Math.max(0,Math.min(grid-1,cell));
            select(cells[1]*grid+cells[0],z);
        }
        canvas.onclick = e=>{
            const rect = canvas.getBoundingClientRect();
            jump(Math.floor((e.clientX-rect.left)*grid/rect.width),
                Math.floor((e.clientY-rect.top)*count/rect.height));
        };
        canvas.onkeydown = e=>{
            if (e.key==="ArrowDown" || e.key==="ArrowUp") select(tile,index+(e.key==="ArrowDown"?1:-1));
            else if (e.key==="ArrowLeft" || e.key==="ArrowRight") {
                jump(Math.floor(centers()[i]*grid/side)+(e.key==="ArrowRight"?1:-1),index);
            } else return;
            e.preventDefault();
        };
    }
    function planes() {
        if (lastTile!==tile) {
            const [x,y] = centers();
            cut(el("XZ"),false,y);
            cut(el("YZ"),true,x);
            const distance = i=>Math.round((i+.5)*633/side)+" \u00b5m";
            el("X").textContent = "X "+distance(x);
            el("Y").textContent = "Y "+distance(y);
            el("Region").textContent = tile===null ? "633 \u00d7 633 \u00b5m" : "Patch "+name(tile);
            el("Whole").disabled = tile===null;
            [...el("Grid").children].forEach((b,i)=>b.setAttribute("aria-pressed",i===tile));
            el("XZ").parentElement.style.setProperty("--cut-x",pct((x+.5)/side));
            el("YZ").parentElement.style.setProperty("--cut-x",pct((y+.5)/side));
        }
        if (lastIndex!==index) {
            face.drawImage(plane,0,0);
            el("Section").textContent = `${index+1} / ${count}`;
            el("Map").closest(".tex-planes").style.setProperty("--cut-z",pct((index+.5)/count));
        }
    }

    function stats() {
        const r = profile[Math.floor(index/slab)];
        el("Band").textContent = `Sections ${r.start}\u2013${r.end}`;
        el("Pull").textContent = `Uniform stretch \u00b7 within 30\u00b0 of ${axis.toUpperCase()}`;
        el("Stats").innerHTML = `<div><span>Texture</span><span>Scan</span><span>+${pct(strain)}</span><span>Change</span></div>`+
            [[r.shg,"Collagen"],[r.tpaf,"Elastic fibers"]].map(([v,label])=>
                `<div><b>${label}</b><span>${pct(v.scan)}</span><span>${pct(v.model)}</span>
                <span>${signed((v.model-v.scan)*100,1)} pp</span></div>`).join("");
        el("Pair").innerHTML = [["Same position",r.same],["Independent",r.independent]].map(([label,v])=>
            `<div><b>${label}</b><i><i style="width:${pct(v)}"></i></i><span>${v.toFixed(3)}</span></div>`).join("");
    }
    const band = ()=>Math.floor(index/slab);
    const jumpBand = i=>select(tile,Math.min(slabs.length-1,Math.max(0,i))*slab+Math.floor((slab-1)/2));
    const margin = 40, end = 18;
    function chart() {
        const w = svg.clientWidth;
        if (!w) return;
        const paired = metric==="pair", current = band();
        const series = paired ? [profile.map(r=>r.same),profile.map(r=>r.independent)] :
            [profile.map(r=>r.shg[metric]*100),profile.map(r=>r.tpaf[metric]*100)];
        const labels = paired ? ["Same position","Independent"] : ["Collagen","Elastic fibers"];
        el("Unit").textContent = paired ? "Original scan \u00b7 mean squared cosine" :
            `${metric==="scan"?"Original scan":"Uniform +"+pct(strain)} \u00b7 within 30\u00b0 of ${axis.toUpperCase()} (%)`;
        [...el("Legend").children].forEach((s,i)=>s.textContent=labels[i]);
        const step = (w-margin-end)/profile.length;
        const limit = paired ? 1 : Math.max(20,Math.ceil(Math.max(...series.flat())/20)*20);
        const x = i=>margin+step*(i+.5), y = v=>181-164*v/limit;
        svg.setAttribute("viewBox",`0 0 ${w} 234`);
        svg.setAttribute("aria-valuenow",current+1);
        svg.setAttribute("aria-valuetext",`Sections ${profile[current].start} to ${profile[current].end}. `+
            labels.map((label,j)=>label+" "+series[j][current].toFixed(paired?3:1)+(paired?"":"%")).join(", "));
        const ticks = Array.from({length:5},(_,i)=>i/4);
        svg.innerHTML = `<rect x="${x(current)-step/2}" y="12" width="${step}" height="169" fill="#dcefeb"/>`+
            ticks.map(t=>`<path class="guide" d="M${margin} ${y(t*limit)}H${w-end}"/>
                <text x="${margin-7}" y="${y(t*limit)+4}" text-anchor="end">${paired?t.toFixed(2):t*limit}</text>
                <text x="${margin+(w-margin-end)*t}" y="201" text-anchor="middle">${Math.round((count-1)*2*t)}</text>`).join("")+
            `<text x="${(w+margin-end)/2}" y="227" text-anchor="middle">Relative depth (\u00b5m)</text>`+
            series.map((values,j)=>{
                const color = j?"#b45424":"#02796e";
                return `<polyline points="${values.map((v,i)=>x(i)+","+y(v)).join(" ")}" stroke="${color}"
                    stroke-width="2.3" ${j?'stroke-dasharray="5 4"':""}/>`+
                    values.map((v,i)=>{
                        const radius = i===current?5:3;
                        const mark = j ? `<rect x="${x(i)-radius}" y="${y(v)-radius}" width="${2*radius}" height="${2*radius}"/>` :
                            `<circle cx="${x(i)}" cy="${y(v)}" r="${radius}"/>`;
                        return `<g fill="${color}" stroke="white" stroke-width="1.2">${mark}<title>${labels[j]}, sections ${profile[i].start}-${profile[i].end}: ${v.toFixed(paired?3:1)}${paired?"":"%"}</title></g>`;
                    }).join("");
            }).join("");
    }
    for (const b of el("Metric").children) b.onclick = ()=>{
        metric = b.value;
        for (const tab of el("Metric").children) tab.setAttribute("aria-pressed",tab===b);
        chart();
    };
    svg.onclick = e=>{
        const rect = svg.getBoundingClientRect();
        jumpBand(Math.floor((e.clientX-rect.left-margin)*slabs.length/(rect.width-margin-end)));
    };
    svg.onkeydown = e=>{
        const keys = {ArrowRight:band()+1, ArrowUp:band()+1, ArrowLeft:band()-1, ArrowDown:band()-1,
            Home:0, End:slabs.length-1};
        if (!Object.hasOwn(keys,e.key)) return;
        e.preventDefault();
        jumpBand(keys[e.key]);
    };
    new ResizeObserver(chart).observe(svg);
    function update(section,direction,amount) {
        index = section;
        axis = direction;
        strain = amount;
        planes();
        const changed = tile!==lastTile || axis!==lastAxis || strain!==lastStrain;
        if (changed) profile = analyze(tile,axis,strain);
        const bandChanged = band()!==Math.floor(lastIndex/slab);
        if (bandChanged) heatmap();
        if (changed || bandChanged) {
            stats();
            chart();
        }
        lastTile = tile;
        lastIndex = index;
        lastAxis = axis;
        lastStrain = strain;
        return tile===null ? null : bounds().map(v=>v/side);
    }
    function exportRows() {
        const [x0,y0,x1,y1] = bounds();
        return profile.map((r,i)=>({
            doi,source:"movie_1_display_atlas",region:name(tile),x0_px:x0,y0_px:y0,x1_exclusive_px:x1,y1_exclusive_px:y1,
            section_start:r.start,section_end:r.end,selected:i===band(),first_relative_um:2*(r.start-1),last_relative_um:2*(r.end-1),
            pull_axis:axis,added_strain:strain,cone_half_angle_deg:30,
            shg_scan_fraction:r.shg.scan,shg_model_fraction:r.shg.model,tpaf_scan_fraction:r.tpaf.scan,tpaf_model_fraction:r.tpaf.model,
            scan_matched_cos2:r.same,scan_independent_cos2:r.independent,scan_excess_cos2:r.excess,
        }));
    }
    return {update,exportRows,select,get tile() {return tile;},reset() {
        tile = null;
        el("Heat").checked = false;
        heatmap();
        el("Metric").firstElementChild.click();
    }};
}
