"use strict";

const DermalFatigue = (() => {
    const arms = ["control","quantity","architecture","both"];
    const mean = values=>values.reduce((a,b)=>a+b,0)/values.length;
    const region = c=>String.fromCharCode(65+c.x)+(c.y+1);
    function change(hot,prior,id) {
        if (prior.has(id)) return hot.has(id)?"retained":"cleared";
        return hot.has(id)?"new":"below";
    }
    function summarize(cells,threshold,prior) {
        const hot = new Set();
        let peak = cells[0], retained = 0;
        for (const cell of cells) {
            if (cell.strain>peak.strain) peak = cell;
            if (cell.strain<=threshold) continue;
            hot.add(cell.id);
            if (prior.has(cell.id)) retained++;
        }
        return {hot,peak,retained,cleared:prior.size-retained,added:hot.size-retained,
            stress:mean(cells.map(c=>c.stress)),mass:mean(cells.map(c=>c.mass)),tv:mean(cells.map(c=>c.tv)),
            p95:cells.map(c=>c.strain).sort((a,b)=>a-b)[Math.ceil(.95*cells.length)-1]};
    }
    function analyze(data,mechanics,axis,percent) {
        const selected = data.cases.find(c=>c.axis===axis && c.percent===percent);
        if (!selected) throw RangeError("No solved fatigue protocol for this load");
        function load(row) {
            const field = mechanics.reconstruct(data,axis,percent,data.ratio,row);
            for (const c of field.cells) {
                c.mass = row.mass[c.id];
                c.tv = row.tv[c.id];
            }
            return field;
        }
        const history = selected.history.map(load);
        const paths = Object.fromEntries(arms.map(key=>[key,selected.arms[key].map(load)]));
        const initial = history[0], damaged = history[data.before];
        const steps = history.map((field,i)=>({i,cycle:i,post:null,fields:[field]}));
        for (let post=0; post<=data.after; post++) {
            steps.push({i:steps.length,cycle:data.before+post,post,fields:arms.map(key=>paths[key][post])});
        }
        function cutoff(excess) {
            const threshold = percent/100*(1+excess/100);
            const before = summarize(damaged.cells,threshold,new Set()).hot;
            const start = summarize(initial.cells,threshold,new Set()).hot;
            for (const step of steps) {
                for (const f of step.fields) {
                    f.stats = summarize(f.cells,threshold,step.post===null ? start : before);
                }
            }
            return threshold;
        }
        return {initial,damaged,steps,cutoff};
    }
    return {analyze,arms,region,summarize,change};
})();

if (typeof module !== "undefined") module.exports = DermalFatigue;
