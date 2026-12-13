"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { simulate, challenge, fluidArm } = require("../longevity");
const { Fluid3D } = require("../fluid");

function near(a, b, tolerance = 1e-10) {
    assert.ok(Math.abs(a - b) < tolerance, `${a} differs from ${b}`);
}

test("adult survival and remaining life reproduce NCHS tables, including the open interval", () => {
    for (const [population, e65] of [["total", 19.51944], ["male", 18.19431], ["female", 20.70755]]) {
        const { rows, years, table } = simulate({ population });
        near(years, table.publishedYearsAt40, 0.00001);
        near(rows[50].survival, table.publishedSurvival90, 1e-6);
        const spent = rows.slice(0, 25).reduce((sum, r) => sum + r.survival * (1 - r.q / 2), 0);
        near((years - spent) / rows[25].survival, e65, 0.00002);
        assert.equal(rows.at(-1).q, null);
        assert.ok(rows.at(-1).survival > 0);
    }
});

test("the mortality null preserves the entire life table even when recovery changes", () => {
    const { rows, years, scenarioYears } = simulate({ mortalityShare: 0 });
    assert.ok(rows[35].scenario.tau < rows[35].base.tau);
    assert.equal(years, scenarioYears);
    for (const row of rows) {
        assert.equal(row.scenarioSurvival, row.survival);
        assert.equal(row.scenarioQ, row.q);
    }
});

test("no change, zero effect and a mechanically irrelevant crosslink removal are mortality controls", () => {
    for (const options of [{ intervention: "none" }, { effect: 0 },
        { intervention: "matrix", matrixShare: 0 }, { intervention: "feedback", matrixShare: 1 }]) {
        const { years, scenarioYears } = simulate(options);
        assert.equal(years, scenarioYears);
    }
});

test("matrix repair acts only on existing burden and fades in calendar time", () => {
    const { rows } = simulate({ intervention: "matrix", start: 60, effect: 0.5, halfLife: 10 });
    for (const row of rows.slice(0, 20)) assert.deepEqual(row.scenario, row.base);
    near(rows[20].scenario.matrix, 0.2);
    near(rows[30].base.matrix - rows[30].scenario.matrix, 0.1);
    for (const row of rows) assert.equal(row.base.feedbackLoss, row.scenario.feedbackLoss);
    for (const row of rows.slice(50)) assert.equal(row.q, row.scenarioQ);
});

test("reduced noise lowers fluctuation amplitude without improving response to the same shock", () => {
    const { rows } = simulate({ intervention: "noise", start: 55, effect: 0.75 });
    assert.equal(rows[0].base.tau, 2);
    assert.equal(rows[50].base.tau, 8);
    const row = rows[35];
    near(row.scenario.rms / row.base.rms, 0.5);
    const trace = challenge(row, 19);
    for (const { base, scenario } of trace) {
        near(base.shocked - base.unshocked, scenario.shocked - scenario.unshocked);
        near(scenario.unshocked, 0.5 * base.unshocked);
    }
    near(1 - trace[4].base.response, row.base.recovery4);
});

test("the 3D comparison receives the selected compartments, never the assumed mortality link", () => {
    const preset = Fluid3D.presets.balanced;
    const { rows } = simulate({ intervention: "matrix", start: 70 });
    const a = fluidArm("baseline", rows[30].base, preset).settings;
    const b = fluidArm("scenario", rows[30].scenario, preset).settings;
    assert.ok(b.links < a.links && b.memory < a.memory);
    assert.equal(b.feedback, a.feedback);
    const other = simulate({ intervention: "matrix", start: 70, mortalityShare: 0 });
    assert.deepEqual(fluidArm("scenario", other.rows[30].scenario, preset).settings, b);
});
