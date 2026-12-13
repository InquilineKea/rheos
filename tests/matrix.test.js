"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const data = require("../matrix-data");
const { field, load, simulate, pulse, end } = require("../matrix");

const config = {
    axis: "y", architecture: "1C", strain: .25, occupancy: .66, gaps: .12,
    restoration: 1, feedback: 1, useRNA: true,
};
const middle = field(data, 1);
const run = overrides => simulate(middle, data.slabs[4], { ...config, ...overrides });
const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);

test("MERFISH: exact 64-bit IDs and independent raw-table totals survive the spatial join", () => {
    const fields = data.fields.map((_, i) => field(data, i));
    const all = fields.flatMap(f => f.points);
    assert.equal(new Set(all.map(p => p.id)).size, 4597);
    assert.ok(all.every(p => /^\d{19}$/.test(p.id) && p.total >= 20 && p.x >= 0 && p.y >= 0 && p.x < 633 && p.y < 633));
    assert.deepEqual(fields.map(f => f.cells.length), [660, 356, 332]);
    assert.deepEqual(fields.map(f => f.cells.reduce((v, c) => v + c.genes.COL1A1, 0)), [4252, 4208, 525]);
    assert.equal(middle.cells.reduce((v, c) => v + c.genes.MMP1, 0), 4);
    assert.ok(middle.cells.some(c => !c.genes.COL1A1), "the candidate gate must not require the output gene");
});

test("directional transfer conserves the intact mean nominal load and respects the strain convention", () => {
    const max = load(.30, "y", "1C");
    near(max.green, .345);
    near(max.stress, 1.13, .05);
    assert.throws(() => load(.31, "y", "1C"), RangeError);
    assert.ok(load(.30, "x", "1C").stress < load(.30, "x", "1A").stress);
    assert.equal(data.slabs.length, 8);
    for (const slab of data.slabs) {
        for (const k of ["x", "y"]) {
            assert.equal(slab[k].length, 144);
            assert.ok(slab[k].every(m => m >= 0 && m <= 1));
        }
    }
    const trial = run({});
    const tiles = trial.rescue[0].localStress;
    assert.ok(Math.max(...tiles) > Math.min(...tiles));
    near(tiles.reduce((a, b) => a + b) / tiles.length, trial.stress, 1e-6);
});

test("repair is a one-time matrix intervention, not a reset of cell signals or transcript counts", () => {
    const before = JSON.stringify(middle.cells);
    const { control, rescue, bounds } = run({ gaps: .24 });
    assert.deepEqual(control.slice(0, pulse), rescue.slice(0, pulse));
    near(rescue[1].occupancy, .66);
    near(rescue[1].output, 1);
    near(rescue[pulse].occupancy, .9);
    near(rescue[pulse].gap, .12);
    near(rescue[pulse].spread, 1);
    assert.deepEqual(rescue[pulse].cellOutput, control[pulse].cellOutput);
    assert.ok(rescue[pulse].output < .9 && rescue[pulse + 1].output > rescue[pulse].output);
    assert.ok(rescue[end].occupancy < .9, "repair is not a persistent clamp");
    const gain = rescue[end].output - control[end].output;
    assert.ok(bounds[end].low <= gain && gain <= bounds[end].high && bounds[end].high > bounds[end].low);
    assert.equal(JSON.stringify(middle.cells), before);
});

test("no damage, zero dose and disconnected mechanosensing do not manufacture rescue effects", () => {
    for (const overrides of [{ occupancy: .9 }, { restoration: 0 }, { feedback: 0 }]) {
        const { rescue, control, bounds } = run(overrides);
        rescue.forEach((r, i) => {
            near(control[i].output, r.output);
            near(bounds[i].low, 0);
            near(bounds[i].high, 0);
            if (overrides.feedback === 0) near(r.output, 1);
        });
        if (overrides.feedback === 0) assert.ok(control[pulse].contact < rescue[pulse].contact);
    }
});

test("RNA and alignment switches have distinct effects; extreme inputs stay finite", () => {
    const flat = run({ architecture: "1A", useRNA: false });
    const heterogeneous = run({ useRNA: false });
    assert.equal(new Set(flat.rescue[30].cellOutput).size, 1);
    assert.ok(new Set(heterogeneous.rescue[30].cellOutput).size > 1);
    assert.notEqual(heterogeneous.rescue[30].output, run({}).rescue[30].output);
    const extreme = run({ occupancy: .45, gaps: .60, strain: 0, restoration: .5 });
    for (const r of [...extreme.rescue, ...extreme.control]) {
        near(r.stress, 0);
        for (const v of [r.occupancy, r.spread, r.yap, r.smad, r.output, ...r.cellOutput]) {
            assert.ok(v >= 0 && v <= 1 + 1e-9);
        }
    }
});
