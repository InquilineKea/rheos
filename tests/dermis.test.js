"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../dermis");

const net = D.patch();
const p = D.defaults;
const samples = D.series(net, p);
const young = samples[0], old = samples.at(-1);
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);

test("elapsed calendar time alone does not cause damage", () => {
    const neutral = { ...p, intrinsic: 0, glycation: 0 };
    const s = D.series(net, neutral).at(-1);
    assert.equal(s.age, 80);
    assert.deepEqual(D.measure(s, neutral), D.measure(young, neutral));
    near(D.load(s).stiffness, D.load(young).stiffness);
});

test("young turnover is balanced and progressively glycates only intact material", () => {
    const s = D.series(net, { ...p, intrinsic: 0 }).at(-1);
    assert.deepEqual(s.intact, young.intact);
    assert.ok(s.linked.every((v, i) => v > 0 && v < s.intact[i]));
    assert.ok(D.load(s).stiffness > D.load(young).stiffness);
    near(D.measure(s, p).synthesis, 1);
});

test("an old cell in a young matrix recovers its own capacity, not a young cell's capacity", () => {
    const matrix = D.swap(old, young, "matrix");
    const cells = D.swap(old, young, "cells");
    assert.deepEqual(matrix.capacity, old.capacity);
    assert.deepEqual(cells.intact, old.intact);
    near(D.measure(matrix, p).synthesis, D.measure(old, p).capacity);
    near(D.measure(cells, p).synthesis, D.measure(old, p).spread);
    const noFeedback = { ...p, feedback: 0 };
    near(D.measure(matrix, noFeedback).synthesis, D.measure(old, noFeedback).synthesis);
    assert.ok(D.measure(matrix, p).mmp < D.measure(old, p).mmp);
});

test("the local injury transfers mass into fragments without spreading immediately to other bundles", () => {
    const copy = D.copy(old);
    D.cut(copy, 56);
    for (const e of net.edges) {
        const i = e.id;
        near(copy.intact[i] + copy.debris[i], old.intact[i] + old.debris[i]);
        if (e.a !== 56 && e.b !== 56) near(copy.intact[i], old.intact[i]);
        else assert.ok(copy.intact[i] < old.intact[i]);
        near(copy.linked[i] / copy.intact[i], old.linked[i] / old.intact[i]);
    }
    const path = D.challenge(old, p, 56);
    assert.ok(path[0].reference > path[0].stiffness);
    assert.equal(path[0].recovery, 0);
    const aged = D.copy(old);
    for (let i = 0; i < 40; i++) D.step(aged, p, 0.125);
    near(path[5].reference, D.load(aged).stiffness);
    assert.notEqual(path[5].reference, path[0].reference);
    assert.equal(old.age, 80);
});

test("interior forces balance; homogeneous contraction agrees with the unit-stretch reaction", () => {
    for (const state of [young, old]) {
        const { reaction } = D.load(state);
        for (const n of net.nodes) if (!n.face) near(reaction[n.id], 0, 1e-8);
        near(reaction.reduce((a, b) => a + b), 0);
    }
    const span = net.nodes.at(-1).x - net.nodes[0].x;
    near(D.motion(young, p).traction, span * D.load(young).stiffness, 1e-7);
});

test("uniformly scaling spring constants scales traction but not equilibrium geometry", () => {
    const s = D.copy(young);
    s.linked.fill(0.5);
    const a = D.load(s), b = D.load(young);
    near(a.stiffness / b.stiffness, 1.3);
    a.u.forEach((v, i) => near(v, b.u[i]));
    near(D.motion(s, p).traction / D.motion(young, p).traction, 1.3);
});

test("matched fluctuations are reproducible and do not enter the separate traction measurement", () => {
    const a = D.motion(old, p, 11), b = D.motion(old, p, 12);
    assert.deepEqual(a, D.motion(old, p, 11));
    assert.notEqual(a.rms, b.rms);
    assert.equal(a.traction, b.traction);
    assert.ok(a.trace.every(Number.isFinite));
});

test("age-80 calibration and numerical refinement remain distinct checks", () => {
    const result = D.measure(old, p);
    near(result.contact, 0.58, 0.01);
    near(result.capacity, 56 / 82, 0.02);
    const refined = D.measure(D.series(net, p, 32).at(-1), p);
    for (const key of ["contact", "synthesis", "intact", "glycatedFraction"]) {
        near(result[key], refined[key], 0.001);
    }
});
