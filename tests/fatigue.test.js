"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const fatigue = require("../fatigue");
const mechanics = require("../mechanics");
const data = require("../fatigue-data");
const single = require("../mechanics-data");

const near = (a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`);

test("all four protocols reproduce the original single-load mesh and branch locally",()=>{
    assert.equal(data.atlas,single.atlas);
    assert.deepEqual(data.shape,single.shape);
    assert.deepEqual(data.size,single.size);
    for (const axis of ["x","y"]) for (const percent of [15,25]) {
        const run = fatigue.analyze(data,mechanics,axis,percent);
        const start = mechanics.field(single,axis,percent,data.ratio);
        const [control,q,a,both] = run.steps[data.before+1].fields;
        for (const c of start.cells) {
            const i = c.id, d = run.damaged.cells[i];
            near(run.initial.cells[i].strain,c.strain);
            near(control.cells[i].strain,d.strain);
            near(q.cells[i].mass,1);
            near(q.cells[i].tv,d.tv);
            near(a.cells[i].mass,d.mass);
            near(a.cells[i].tv,0);
            near(both.cells[i].strain,c.strain);
            near(both.cells[i].stress,c.stress);
        }
        assert.ok(run.damaged.cells.some(c=>c.mass<.95 && c.tv>0));
        assert.ok(run.damaged.cells.some(c=>c.mass>.99));
    }
});

test("all 260 fatigue equilibria preserve imposed displacement and do not spontaneously add collagen",()=>{
    let cases = 0;
    for (const {axis,percent} of data.cases) {
        const run = fatigue.analyze(data,mechanics,axis,percent);
        for (const step of run.steps) step.fields.forEach((f,j)=>{
            cases++;
            assert.ok(f.minJ>0 && f.residual<1e-8 && f.energy<=f.uniformEnergy);
            near(f.cells.reduce((s,c)=>s+c.strain,0)/f.cells.length,percent/100,1e-12);
            if (step.i===0 || step.post===0) return;
            const prev = run.steps[step.i-1].fields[j];
            assert.ok(f.cells.every(c=>c.mass>0 && c.mass<=prev.cells[c.id].mass && c.tv>=0 && c.tv<=1));
            assert.ok(f.energy<prev.energy);
        });
    }
    assert.equal(cases,260);
});

test("hotspots track material locations; changing cutoff can reverse the count ranking without altering mechanics",()=>{
    const run = fatigue.analyze(data,mechanics,"y",25);
    const [,q,a] = run.steps[data.before+1].fields;
    near(run.cutoff(10),.275);
    assert.ok(q.stats.hot.size<a.stats.hot.size && q.stats.peak.strain>a.stats.peak.strain);
    const originalStress = a.stats.stress;
    const prior = run.damaged.stats.hot;
    const statuses = a.cells.map(c=>fatigue.change(a.stats.hot,prior,c.id));
    assert.equal(statuses.filter(k=>k==="new").length,a.stats.added);
    assert.equal(statuses.filter(k=>k==="cleared").length,a.stats.cleared);
    assert.equal(a.stats.hot.size,prior.size-a.stats.cleared+a.stats.added);
    near(run.cutoff(12),.28);
    assert.ok(q.stats.hot.size>a.stats.hot.size);
    assert.equal(a.stats.stress,originalStress);
    run.cutoff(50);
    assert.equal(a.stats.hot.size,0);
});
