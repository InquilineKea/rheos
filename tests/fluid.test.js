"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../fluid.js");
const V = F.Fluid3D;

function near(actual, expected, tolerance = 1e-10) {
    assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
}

test("unforced transport redistributes energy but preserves energy and enstrophy", () => {
    const q = new F.State(99).z;
    const derivative = new Float64Array(F.M);
    F.advect(q, derivative);
    assert.ok(F.norm2(derivative) > 1);
    near(q.reduce((sum, x, i) => sum + x * derivative[i], 0), 0);
    near(q.reduce((sum, x, i) => sum + x * derivative[i] * F.modes[i >> 1].k ** 2, 0), 0);
});

test("elastic exchange cancels in the first law; a passive fluid only dissipates", () => {
    const state = new F.State(17);
    state.kick();
    state.h.set(state.z);
    const p = F.parameters(1, F.presets.rigid);
    p.gain = p.drive = 0;
    p.force.fill(0);
    const { heat, power, expense } = state.evaluate(state.q, state.h, p, true);
    assert.equal(power, 0);
    assert.equal(expense, 0);
    assert.ok(heat > 0);
    const rate = state.q.reduce((s, q, i) => s + q * state.dq[i] + p.modulus * state.h[i] * state.dh[i], 0);
    near(rate, -heat);
    const start = state.energy(p);
    for (let i = 0; i < 100; i++) state.step(p);
    assert.ok(state.energy(p) < start);
});

test("halving dt gives second-order convergence without stochastic forcing", () => {
    const p = F.parameters(0.7, F.presets.balanced);
    p.force.fill(0);
    const results = [F.DT * 2, F.DT, F.DT / 2].map(dt => {
        const state = new F.State(47);
        state.kick();
        for (let i = 0; i < 2 / dt; i++) state.step(p, dt);
        return state.q;
    });
    const ratio = F.distance(results[0], results[1]) / F.distance(results[1], results[2]);
    assert.ok(ratio > 3.8 && ratio < 4.2);
});

test("rolling covariance resolves two equal orthogonal directions and the ACF crossing", () => {
    const samples = Array.from({ length: 120 }, (_, i) => {
        const q = new Float64Array(F.M);
        q[0] = 8 + Math.cos(i * Math.PI / 10);
        q[1] = Math.sin(i * Math.PI / 10);
        return q;
    });
    const stats = F.statistics(samples);
    near(stats.activity, 1);
    near(stats.dimension, 2);
    near(stats.correlation, Math.acos(1 / Math.E) * F.SAMPLE * 10 / Math.PI, 0.002);
    assert.equal(F.statistics(samples.map(() => samples[0])).dimension, null);
});

test("probe agrees with the closed-form, uncoupled scalar control integral", () => {
    const p = F.parameters(0, F.presets.balanced);
    p.modulus = 0;
    p.gain = 0.6;
    p.damping.fill(0.2);
    const { control, gap } = F.response(p);
    near(gap, 0.8);
    near(control, 0.6 ** 2 * (1 - Math.exp(-3.2)) / 1.6, 0.00003);
    p.gain = 0;
    assert.equal(F.response(p).control, 0);
});

test("age changes preserve memory and flow, including the correct parameter and impulse work", () => {
    const run = new F.Run(14, F.presets.noisy, 1);
    for (let i = 0; i < 120; i++) run.advance();
    const before = run.state.copy();
    const residual = run.read().residual;
    run.configure(0.4);
    assert.deepEqual(run.state.h, before.h);
    assert.deepEqual(run.state.q, before.q);
    run.perturb();
    near(F.distance(run.state.q, before.q), 1);
    near(run.read().residual, residual);
    assert.equal(run.recovery, 0);
    const reference = run.shadow;
    for (let i = 0; i < F.HORIZON / F.SAMPLE; i++) run.advance();
    assert.deepEqual(run.state.z, reference.z);
    assert.equal(run.shadow, null);
    near(run.recovery, 1 - F.distance(run.state.q, reference.q));
    assert.ok(Math.abs(run.read().residual) < 0.002 * run.dissipated);
});

test("with age effects disabled all three matched arms are identical", () => {
    const [young, old, treated] = F.trial(0, F.presets.stable);
    for (const key of ["activity", "dimension", "switchGain", "recovery", "energy", "entropy", "spent"]) {
        assert.equal(young[key], old[key]);
        assert.equal(young[key], treated[key]);
    }
});

test("with feedback disabled a changed target cannot move the nonlinear fluid", () => {
    const [young, old] = F.trial(42, { ...F.presets.balanced, feedback: 1 });
    assert.ok(young.switchGain > 0);
    assert.equal(old.switchGain, 0);
    assert.equal(old.control, 0);
});

test("noise alone changes observed fluctuations, not the linear probe", () => {
    const [young, old] = F.trial(42, F.presets.noiseOnly);
    assert.ok(old.activity > young.activity);
    assert.equal(old.gap, young.gap);
    assert.equal(old.control, young.control);
    assert.notEqual(old.switchGain, young.switchGain);
});

test("3D modes have two orthonormal polarizations perpendicular to each wave vector", () => {
    const dot = (p, q) => p.reduce((s, x, i) => s + x * q[i], 0);
    for (let i = 0; i < V.modes.length; i += 2) {
        const { x, y, z, e } = V.modes[i], other = V.modes[i + 1].e;
        for (const basis of [e, other]) {
            near(dot(basis, basis), 1);
            near(dot([x, y, z], basis), 0);
        }
        near(dot(e, other), 0);
    }
});

test("3D inviscid transport conserves energy and helicity, but can stretch vortices", () => {
    const q = new V.State(87).z;
    const d = new Float64Array(V.M);
    V.advect(q, d);
    let helicityRate = 0;
    for (const { i, k, pol } of V.modes) {
        if (pol) continue;
        helicityRate += k * (d[i + 1] * q[i + 2] + d[i + 2] * q[i + 1]
            - d[i] * q[i + 3] - d[i + 3] * q[i]);
    }
    near(helicityRate, 0);
    near(q.reduce((s, x, i) => s + x * d[i], 0), 0);
    const enstrophyRate = q.reduce((s, x, i) => s + x * d[i] * V.modes[i >> 1].k ** 2, 0);
    assert.ok(Math.abs(enstrophyRate) > 1);
});

test("3D advection of two shear waves generates the expected mixed mode", () => {
    const mode = (x, y, z, pol) => V.modes.find(m => m.x === x && m.y === y && m.z === z && m.pol === pol);
    const q = new Float64Array(V.M), d = new Float64Array(V.M);
    // u = sqrt(2) (cos z, -cos x, 0); -(u.grad)u = (0, -2 sin x cos z, 0).
    q[mode(0, 0, 1, 0).i] = 1;
    q[mode(1, 0, 0, 0).i] = 1;
    V.advect(q, d);
    near(d[mode(1, 0, 1, 0).i + 1], Math.SQRT1_2);
    near(d[mode(-1, 0, 1, 0).i + 1], Math.SQRT1_2);
    near(V.norm2(d), 1);
});

test("3D vortex location responds to depth and respects periodic boundaries", () => {
    const base = new V.State(42);
    const kick = z => {
        const state = base.copy();
        state.kick(3, 2, 1, z);
        near(V.distance(base.q, state.q), 1);
        return state.q;
    };
    near(V.distance(kick(0), kick(V.TAU)), 0);
    assert.ok(V.distance(kick(0), kick(Math.PI)) > 0.5);
});

test("3D age-neutral trials remain matched through both nonlinear response tests", () => {
    const [young, old, treated] = V.trial(42, V.presets.stable);
    for (const key of ["energy", "activity", "recovery", "switchGain", "dimension"]) {
        assert.ok(Number.isFinite(young[key]));
        assert.equal(young[key], old[key]);
        assert.equal(old[key], treated[key]);
    }
    assert.ok(Math.abs(young.residual) < 0.002 * young.dissipated);
    assert.equal(young.dimensions, 3);
});
