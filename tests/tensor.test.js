"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const model = require("../tensor");
const matrix = require("../matrix");
const data = require("../matrix-data");

const near = (x, y, epsilon = 1e-8) => assert.ok(Math.abs(x - y) < epsilon, `${x} vs ${y}`);
const intact = { k: 1, fibers: [[.6, .8, 0, .4], [0, 0, 1, .6]] };
const unloaded = [1,0,0,0,1,0,0,0,1];
const mixed = [.16, -.04, .11, .13, -.21, .07];

test("zero stress at rest and under pure rotation; reject inverted or collapsed volumes", () => {
    for (const F of [unloaded, [0,-1,0,1,0,0,0,0,1]]) {
        const r = model.response(F, intact);
        near(r.J, 1);
        near(r.energy, 0);
        r.P.forEach(v => near(v, 0));
    }
    assert.throws(() => model.response([-1,0,0,0,1,0,0,0,1], intact), RangeError);
    assert.throws(() => model.inverse(new Array(9).fill(0)), RangeError);
});

test("mixed deformation: first Piola stress differentiates energy and Cauchy stress is symmetric", () => {
    const [r] = model.compare(mixed, .75, [intact], false);
    const energy = F => model.response(F, intact).energy;
    const h = 1e-6;
    for (let i = 0; i < 9; i++) {
        const plus = r.F.slice(), minus = r.F.slice();
        plus[i] += h;
        minus[i] -= h;
        near(r.P[i], (energy(plus) - energy(minus)) / (2 * h));
        near(r.sigma[i], model.transpose(r.sigma)[i]);
    }
    const path = model.path(mixed);
    near(r.reaction, (energy(path.at(.75 + h).F) - energy(path.at(.75 - h).F)) / (2 * h));
    model.mul(r.F, model.inverse(r.F)).forEach((x, i) => near(x, unloaded[i]));
    const rotated = model.mul([0,0,1,1,0,0,0,1,0], r.F);
    near(energy(rotated), r.energy);
});

test("simple shear: finite normal term, exact principal strains and volume conservation", () => {
    for (const i of [3,4,5]) {
        const e = new Array(6).fill(0);
        e[i] = -.4;
        const [r] = model.compare(e, 1, [intact], false);
        near(r.J, 1);
        near(r.E[i === 3 ? 4 : 8], .08);
        near(r.E[[1,2,5][i-3]], -.2);
        near(r.strains[0], .04 + Math.sqrt(.04 ** 2 + .2 ** 2));
        near(r.strains[1], 0);
        near(r.strains[2], .04 - Math.sqrt(.04 ** 2 + .2 ** 2));
    }
});

test("isochoric pull recruits the axial family but not compressed transverse fibers", () => {
    const lateral = 1 / Math.sqrt(1.25) - 1;
    for (const t of [0, .1, .5, 1]) {
        const [r] = model.compare([.25,lateral,lateral,0,0,0], t, [intact], false);
        near(r.J, 1);
        near(r.strains[0], (1.25 ** (2*t) - 1) / 2);
        near(model.localFiber(r, [0, 0, 1], 1).tension, 0);
        near(model.localFiber(r, [1, 0, 0], 1).stretch, 1.25 ** t);
        if (t > 0) assert.ok(model.localFiber(r, [1, 0, 0], 1).tension > 0);
    }
});

test("real matrix snapshots respond differently at fixed strain and match path load without changing the snapshots", () => {
    const field = matrix.field(data, 1), slab = data.slabs[4];
    const run = matrix.simulate(field, slab, {
        strain: .25, axis: "y", architecture: "1C", occupancy: .66, gaps: .12,
        feedback: 1, restoration: 1, useRNA: true,
    });
    const mats = [run.rescue[0], run.control[80], run.rescue[80]].map(s => model.material({ field, slab }, s));
    const fixed = model.compare(mixed, .8, mats, false);
    assert.deepEqual(fixed[0].F, fixed[1].F);
    assert.ok(fixed[0].reaction > fixed[2].reaction && fixed[2].reaction > fixed[1].reaction);
    const matched = model.compare(mixed, .8, mats, true);
    assert.ok(matched[1].t > matched[2].t && matched[2].t > matched[0].t);
    matched.forEach(r => near(r.reaction, fixed[0].reaction));
    const limit = model.compare(mixed, 1, [intact, { k: .001, fibers: [] }], true);
    assert.equal(limit[1].capped, true);
    assert.ok(limit[1].reaction < limit[0].reaction);
    const equal = model.compare(mixed, 1, [mats[0], mats[0]], true);
    assert.deepEqual(equal[0], equal[1]);
});
