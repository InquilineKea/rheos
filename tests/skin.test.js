"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Skin = require("../skin");
const { reference, poses } = require("../skin-data");

const near = (a, b, tolerance = 1e-10) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);

test("Hamburg S1: preserve site, age group, instrument-specific n and missing quartiles", () => {
    assert.equal(Object.keys(reference).length, 18);
    assert.deepEqual(reference.R7.values[0][1], [60, .633, .166]);
    assert.deepEqual(reference.R7.values[4][1], [60, .409, .086]);
    assert.deepEqual(reference.CM.values[0][0], [60, 54.77, 10.49]);
    assert.deepEqual(reference.SEw.values[0][1], [60, 81.05, 29.25, 58.92, 80.15, 91.13]);
    assert.equal(reference.MI.values[1][1][0], 52);
    assert.equal(reference.DSC.values[1][1][0], 60);
    for (const { doi, values } of Object.values(reference)) {
        assert.equal(values.length, 5);
        for (const group of values) {
            assert.equal(group.length, 5);
            for (const cell of group) {
                assert.ok(cell.every(Number.isFinite));
                assert.ok(cell[2] > 0);
                assert.equal(cell.length, doi.endsWith("16773") ? 3 : 6);
                if (cell.length === 6) assert.ok(cell[3] <= cell[4] && cell[4] <= cell[5]);
            }
        }
    }
});

test("archive: every cheek pose uses a consistent reference mesh and ordered principal strains", () => {
    assert.equal(Object.keys(poses).length, 4);
    let count = 0;
    for (const donor of Object.values(poses)) {
        assert.deepEqual(Object.keys(donor), ["smile","open","pout","puff"]);
        for (const mesh of Object.values(donor)) {
            assert.equal(mesh.xyz.length, mesh.wave.length);
            assert.equal(mesh.tri.length, mesh.strain.length);
            assert.equal(new Set(mesh.sourceIds).size, mesh.tri.length);
            assert.ok(mesh.sourceIds.every(i => i >= 1 && i <= mesh.total));
            const field = Skin.field(mesh);
            assert.ok(field.elements.every(e => e.area > 0 && e.min > -.5 && e.max >= e.min));
            // Area stretches are products of the two principal stretch ratios.
            const deformed = Skin.field({ ...mesh, xyz:mesh.xyz.map(v => v.slice(3).concat(v.slice(0,3))) });
            const predicted = field.elements.reduce((s,e) => s + e.area * Math.sqrt((1+2*e.min)*(1+2*e.max)),0);
            near(deformed.area / predicted,1,.00005);
            count += mesh.tri.length;
        }
    }
    assert.equal(count, 72380);
    assert.equal(poses.pp0B.smile.frame, 13);
    assert.equal(poses.pp0B.pout.frame, 10);
    assert.ok(Skin.field(poses.pp0B.smile).max > .05);
    near(Skin.field(poses.pp01.smile).min,-.060135,.000002);
});

test("step loading: creep and relaxation approach the correct equilibria and freely unload", () => {
    const { K, G } = Skin.material(Skin.baseline);
    const amplitude = .12;
    for (const mode of ["creep","relax"]) {
        const { rows, first } = Skin.probe(Skin.baseline,{ amplitude, mode, hold:150, rest:150, cycles:1 });
        const on = rows.filter(r => r.phase === "hold");
        near(on[0].stress/on[0].strain,K+G);
        near(on.at(-1).stress/on.at(-1).strain,K);
        assert.ok(on.every(r => (mode === "creep" ? r.stress : r.strain) === amplitude));
        near(first.recovery,1);
        assert.ok(first.immediate < first.recovery);
        assert.ok(rows.filter(r => r.phase === "recover").every(r => r.stress === 0));
    }
    assert.throws(() => Skin.probe(Skin.baseline,{ cycles:0 }), RangeError);
});

test("hysteresis: external work equals stored energy plus viscous and softening losses", () => {
    for (const mode of ["creep","relax"]) {
        const { rows, loss, retained, fatigueLoss } = Skin.probe(Skin.baseline,{ mode, cycles:12 });
        let work = 0;
        for (let i=1; i<rows.length; i++) {
            const a = rows[i-1], b = rows[i];
            work += .5 * (a.stress+b.stress) * (b.strain-a.strain);
            assert.ok(b.loss >= a.loss && b.time >= a.time);
        }
        assert.ok(fatigueLoss > 0 && loss > 0 && retained < 1);
        near(work,rows.at(-1).energy + loss + fatigueLoss);
    }
    const noWear = Skin.probe(Skin.baseline,{ fatigue:false });
    near(noWear.retained,1);
    near(noWear.fatigueLoss,0);
    assert.ok(noWear.loss > 0);
});

test("matched remodeling: zero dose is null and changing cells cannot instantly rebuild collagen", () => {
    const base = Skin.baseline, restored = {cells:1};
    const control = Skin.restore(base,{},12);
    assert.deepEqual(Skin.restore(base,{cells:0,collagen:0,hydration:0,elastin:0},12),control);
    near(Skin.restore(base,restored,0).collagen,base.collagen);
    assert.ok(Skin.restore(base,restored,12).collagen > control.collagen);
    near(Skin.restore(base,{collagen:1},0).cells,base.cells);
    const a = Skin.probe(base,{cycles:1}), b = Skin.probe(Skin.restore(base,restored,0),{cycles:1});
    assert.deepEqual(a,b);
});

test("pose interpolation respects endpoints and maps compression, not extension, to folds", () => {
    const s = Skin.baseline, field = Skin.field(poses.pp01.smile);
    near(Skin.expression(s,0),0);
    near(Skin.expression(s,1),1);
    near(Skin.expression(s,2),1);
    assert.ok(Skin.expression(s,2.25) > Skin.expression(s,6));
    near(Skin.folds(field,s,0).coverage,0);
    const peak = Skin.folds(field,s,1);
    assert.ok(peak.coverage > 0 && peak.coverage < 1);
    assert.ok(Skin.folds(field,{...s, hydration:1},1).coverage < peak.coverage);
    field.elements.forEach((e,i) => {
        if (e.min >= 0) near(peak.amplitudes[i],0);
    });
});
