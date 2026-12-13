"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const data = require("../collagen-data");
const model = require("../collagen");

const near = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

test("Zhou's reported cohort means, extremes and S22 survive table extraction", () => {
    const samples = data.samples;
    assert.equal(new Set(samples.map(s => s.id)).size, 24);
    near(mean(samples.map(s => s.e2)), 20.59, 0.005);
    near(mean(samples.map(s => s.maxStress)), 3.91, 0.005);
    assert.equal(Math.max(...samples.map(s => s.thickness)), 111.8);
    assert.equal(Math.min(...samples.map(s => s.thickness)), 16.7);
    assert.deepEqual(samples.find(s => s.id === "S22"), {
        id: "S22", age: 88, e1: 0.001, e2: 21.66, maxStress: 2.9,
        maxStrain: 0.45, midStrain: 0.39, density: 0.61, thickness: 47.3,
        thicknessSE: 1.7, orientation: 0.14, angle: 42,
    });
});

test("He figure readings preserve group sizes and the distinction between roughness and indentation", () => {
    for (const groups of Object.values(data.roughness)) {
        assert.deepEqual(groups.map(g => g.length), [6, 6]);
    }
    // Independently read off the horizontal group means in Fig. 1F (nm).
    near(mean(data.roughness.papillary[0]), 14.5, 1);
    near(mean(data.roughness.papillary[1]), 57, 1);
    near(mean(data.roughness.reticular[0]), 29.5, 1);
    near(mean(data.roughness.reticular[1]), 76, 1);
    assert.deepEqual(data.bundles.map(b => [b.group, b.stiffness, b.hardness]),
        [["younger", 0.04, 4.2], ["older", 0.07, 6.1]]);
});

test("the stress interpolation respects the measured interval and does not impute missing moduli", () => {
    const missing = [];
    for (const sample of data.samples) {
        const fit = model.fit(sample);
        if (!fit) {
            missing.push(sample.id);
            continue;
        }
        near(fit.stress(0), 0);
        near(fit.stress(sample.maxStrain), sample.maxStress);
        near(fit.stress(fit.halfStrain), sample.maxStress / 2);
        assert.throws(() => fit.stress(sample.maxStrain + 0.01), RangeError);
        assert.throws(() => fit.stress(-0.1), RangeError);
        const h = 1e-6;
        near((sample.maxStress - fit.stress(sample.maxStrain - h)) / h, sample.e2, 0.001);
    }
    assert.deepEqual(missing, ["S11", "S18", "S24"]);
});

test("age and the held-out midpoint cannot change the predicted curve", () => {
    const s = data.samples[21];
    const original = model.fit(s);
    const changed = model.fit({ ...s, age: 28, midStrain: 0.1 });
    assert.equal(original.halfStrain, changed.halfStrain);
    assert.equal(original.stress(0.3), changed.stress(0.3));
    assert.equal(model.evaluate(data.samples).count, 21);
    assert.ok(Math.abs(original.halfStrain - s.midStrain) > 0.02);
});

test("a uniform axial distribution has the analytic fraction inside the transformed cone", () => {
    const bins = Array(36).fill(1);
    near(model.alignedFraction(bins), 1 / 3);
    near(model.alignedFraction(bins, Math.sqrt(3), 1), 0.5);
    near(model.alignedFraction(bins, 2, 2), 1 / 3);
    near(model.alignedFraction([1, 0, 0, 0, 0, 1]), 1);
    near(model.alignedFraction([0, 0, 1, 1, 0, 0]), 0);
});

test("only the 10% profile drives predictions; width assumptions do not change observations", () => {
    const free = model.alignment(data.s22Angles, "free");
    const fixed = model.alignment(data.s22Angles, "fixed");
    assert.deepEqual(free.map(v => v.strain), [0.1, 0.15, 0.3, 0.4]);
    assert.deepEqual(free.map(v => v.observed), fixed.map(v => v.observed));
    near(free[0].predicted, free[0].observed);
    assert.ok(free[3].predicted > fixed[3].predicted);
    const altered = model.alignment({ ...data.s22Angles, 40: Array(36).fill(1) }, "free");
    assert.notEqual(altered[3].observed, free[3].observed);
    assert.equal(altered[3].predicted, free[3].predicted);
});

test("continuous S22 deformation preserves volume in free mode and stops at the imaged interval", () => {
    const initial = data.s22Angles[10];
    let last = 0;
    for (let i = 100; i <= 400; i++) {
        const stretch = model.deformation(initial, i / 1000, "free");
        near(stretch.axial * stretch.lateral ** 2, 1);
        near(1.1 * stretch.axial, 1 + i / 1000);
        assert.ok(stretch.predicted >= last);
        last = stretch.predicted;
    }
    assert.throws(() => model.deformation(initial, 0.41, "free"), RangeError);
    assert.throws(() => model.deformation(initial, 0.09, "fixed"), RangeError);
});

test("skin stretch starts at the scanned geometry and preserves volume on both axes", () => {
    assert.deepEqual(model.skinStretch(0, "x"), [1, 1, 1]);
    const [x, y, z] = model.skinStretch(0.30, "x");
    near(x, 1.3);
    near(y, z);
    near(x * y * z, 1);
    assert.deepEqual(model.skinStretch(0.30, "y"), [y, x, z]);
    assert.throws(() => model.skinStretch(-0.01, "x"), RangeError);
    assert.throws(() => model.skinStretch(0.31, "x"), RangeError);
});

test("dermal section analysis follows cyan ridges, not orthogonal red lines or mosaic seams", () => {
    const size = 60, rgba = new Uint8ClampedArray(4 * size * size);
    for (let p = 0; p < size * size; p++) {
        const x = p % size, y = Math.floor(p / size);
        rgba[4 * p] = x % 4 < 2 ? 255 : 0;
        rgba[4 * p + 1] = rgba[4 * p + 2] = 3 * y + 30 * Math.floor(x / 20);
    }
    const bins = model.sectionDirections(rgba, size);
    near(model.alignedFraction(bins.x), 1);
    near(model.alignedFraction(bins.y), 0);
});
