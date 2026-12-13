"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const skin = require("../skin");
const model = require("../fibers")(skin,require("../collagen-data"));
const field = skin.field(require("../skin-data").poses.pp01.smile);
const {baseline,protocol} = skin;
const tissue = (config,key="structure",steps=12) => model.tissue(config,key,baseline,steps,protocol);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);

test("the 2x2 contrast changes density without changing fiber quality, or vice versa", () => {
    const config = model.defaults();
    const [ref,more,shape,both] = model.compare(config,baseline,12,protocol,field);
    for (const [a,b] of [[ref,shape],[more,both]]) {
        assert.equal(a.state.collagen,b.state.collagen);
        for (const key of ["hydration","cells","elastin"]) assert.equal(a.state[key],b.state[key]);
        assert.notEqual(a.probe.last.residual,b.probe.last.residual);
        assert.notEqual(a.fold.rms,b.fold.rms);
    }
    for (const [a,b] of [[ref,more],[shape,both]]) {
        near(b.state.collagen-a.state.collagen,config.added);
        for (const key of [...Object.keys(model.labels),"broken","exchanged"]) {
            assert.equal(a.state.network[key],b.state.network[key]);
        }
    }
    const same = {...config,added:0,target:{...config.start}};
    for (const key of Object.keys(model.arms)) assert.deepEqual(tissue(same,key),ref.state);
    assert.throws(()=>tissue({...config,added:.5},"quantity"),RangeError);
});

test("balanced replacement conserves mass; no time, no degradation or no capacity removes its effect", () => {
    const c = model.defaults(), still = {...c,target:{...c.target,turnover:0}};
    const a = tissue(c), b = tissue(still);
    assert.equal(a.collagen,b.collagen);
    assert.ok(a.network.broken<b.network.broken);
    for (const [steps,cells,fragmentation] of [[0,1,.3],[20,0,.3],[20,1,0]]) {
        const result = config => model.tissue({...config,target:{...config.target,fragmentation}},
            "structure",{...baseline,cells},steps,protocol);
        assert.deepEqual(skin.probe(result(c)),skin.probe(result(still)));
    }
});

test("crimp delays recruitment, alignment trades transverse for axial stiffness and coupling needs elastin", () => {
    const c = model.defaults();
    const change = edits => ({...c,target:{...c.start,...edits}});
    const x = tissue(c,"reference").network, y = tissue(change({alignment:.8})).network;
    assert.ok(y.kx>x.kx && y.ky<x.ky && y.sag>x.sag);
    assert.equal(model.pull(x,0,0).stress,0);
    assert.ok(model.pull(x,0,.03).recruited < model.pull(x,0,.25).recruited);
    assert.ok(tissue(change({crimp:0})).network.K > x.K);
    const noElastin = coupling => model.tissue(change({coupling}),"structure",{...baseline,elastin:0},12,protocol);
    assert.deepEqual(skin.probe(noElastin(0)),skin.probe(noElastin(1)));
});

test("equal stiffness does not enforce equal recovery; crosslink drag can be switched off", () => {
    const c = model.defaults();
    c.target = {...c.start,links:1};
    c.added = model.match(c,baseline,12,.15)-c.density;
    const stress = key => model.pull(tissue(c,key).network,0,.15).stress;
    near(stress("quantity"),stress("structure"));
    const recovery = key => skin.probe(tissue(c,key)).last.recovery;
    assert.ok(recovery("quantity")>recovery("structure"));
    const before = recovery("structure"), force = stress("structure");
    c.drag = false;
    near(stress("structure"),force);
    assert.ok(recovery("structure")>before);
});

test("secant matches nonlinear equilibrium, sweep and full trace agree, and cyclic work balances", () => {
    for (const mode of ["creep","relax"]) for (const angle of [0,45,90]) {
        const p = {...protocol,mode,cycles:8};
        const s = model.tissue({...model.defaults(),angle},"paired",baseline,12,p);
        const n = s.network, t = skin.probe(s,p);
        near(model.pull(n,angle,n.referenceStrain).stress,mode==="creep" ? p.amplitude : n.K*p.amplitude);
        near(model.pull(n,90,n.sag).stress,.04);
        assert.deepEqual(skin.probe(s,p,true).last,t.last);
        let work = 0;
        for (let i=1; i<t.rows.length; i++) {
            const a = t.rows[i-1], b = t.rows[i];
            work += .5*(a.stress+b.stress)*(b.strain-a.strain);
        }
        near(work,t.rows.at(-1).energy+t.loss+t.fatigueLoss);
        const flat = skin.folds(field,s,0);
        near(flat.rms,0);
        assert.ok(skin.expression(s,6)<skin.expression(s,2.25));
    }
});

test("attribution splits a two-factor interaction equally and leaves unchanged factors at zero", () => {
    const c = model.defaults();
    c.target = {...c.start,alignment:.25,coupling:.8};
    const results = model.drivers(c,({target:t})=>4*t.alignment + 8*t.alignment*(t.coupling-.35));
    near(results.find(r=>r.key==="alignment").share,1.45);
    near(results.find(r=>r.key==="coupling").share,.45);
    near(results.find(r=>r.key==="coupling").alone,0);
    assert.equal(results.filter(r=>r.share===0).length,4);
});

test("the six contributions reconcile with the architecture-only change, never the added density", () => {
    const c = model.defaults();
    const get = config=>skin.probe(tissue(config),protocol,true).last.recovery;
    const change = get(c)-skin.probe(tissue(c,"reference")).last.recovery;
    const drivers = model.drivers(c,get);
    near(drivers.reduce((sum,r)=>sum+r.share,0),change);
    assert.deepEqual(drivers,model.drivers({...c,added:0},get));
    assert.ok(model.drivers({...c,target:c.start},get).every(d=>d.share===0 && d.alone===0));
});
