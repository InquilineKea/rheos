"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {fitCSV, header, survey, dot, tensile} = require("../calibration");
const data = require("../calibration-data");
const {samples} = require("../collagen-data");

const near = (x,y,tol=1e-8) => assert.ok(Math.abs(x-y) < tol, `${x} vs ${y}`);

test("Zhou deleted predictions match explicit sklearn leave-one-out fits, including omission sensitivity", () => {
    const result = tensile(samples);
    near(result.simple.mae,7.24157830384);
    near(result.full.mae,6.82244453788);
    near(result.age.mae,5.30463144462);
    near(result.full.rmse,8.53332337949);
    assert.equal(result.rows.filter(r=>r.gain>0).length,12);
    near(Math.min(...result.rows.map(r=>r.omitted)),-.14138457204);
    near(Math.max(...result.rows.map(r=>r.omitted)),1.27375881556);
    near(tensile(samples,"e2",true).gain,.0386547062);
    near(tensile(samples,"maxStress").gain,-.1630069853);
    near(tensile(samples,"maxStress",true).gain,-.2453645877);
});

test("a specimen's own outcome never enters its prediction or its omitted-sample check", () => {
    const altered = samples.map(s=>s.id==="S22" ? {...s,e2:900} : s);
    const {rows} = tensile(altered);
    near(rows[21].simple,23.3979832349);
    near(rows[21].full,22.0134774875);
    near(rows[21].omitted,tensile(samples).rows[21].omitted);
    assert.throws(()=>tensile([...samples,samples[0]]),/distinct/);
    assert.throws(()=>tensile([{...samples[0],density:null},...samples.slice(1)]),/complete/);
});

test("rank fits preserve published scale and do not pool the independent age check", () => {
    for (const outcome of ["Ra","Rz"]) {
        const {beta,r,r2} = data.fan[outcome];
        r.slice(0,3).forEach(row => near(dot(beta,row),row[3]));
        near(dot(beta,r[3]),r2);
    }
    near(data.fan.Rz.r2,.139,.002);
    near(data.fan.Ra.r2,.170,.002);
    const [raw,partial] = data.depth.Rz.recoil;
    near(raw,-.336);
    near(partial,(-.336 + .626*.599) / Math.sqrt((1-.626**2)*(1-.599**2)));
    assert.deepEqual(data.zhang.eye.Wrinkle,[2.875,-.036,.73,.144]);
    assert.deepEqual(data.checks.map(d=>d.n),[200,29]);
    assert.ok(data.checks.every(d => d.ci[0] < 0 && d.ci[1] > 0));
});

test("geographic holdout covers every eligible record and reproduces regional Brier errors", () => {
    const {models,regionN,n,cases} = data.survey;
    assert.equal(n,2681);
    assert.equal(cases,1376);
    assert.equal(regionN.reduce((a,b)=>a+b),n);
    for (const {bins,brier,regions} of Object.values(models)) {
        assert.equal(bins.reduce((s,[k])=>s+k,0),n);
        near(bins.reduce((s,[k,,y])=>s+k*y,0),cases,.00001);
        near(dot(regions,regionN)/n,brier);
    }
    near(models.age.brier,.199637,.000001);
    near(models.both.brier,.198404,.000001);
    assert.equal(models.both.regions.filter((v,i)=>v < models.age.regions[i]).length,3);
});

test("age-only estimates ignore excluded measurements and the combined fit uses the workbook coding", () => {
    const {models} = data.survey;
    assert.deepEqual(survey(models,"age",41,5,1),survey(models,"age",41,29,3));
    const [p,low,high] = survey(models,"both",45,15,3);
    near(p,.70817123);
    near(low,.64315665);
    near(high,.76565655);
    assert.ok(p > survey(models,"both",45,15,1)[0]);
    for (const k of Object.keys(models)) {
        for (const age of [18,87]) for (const h of [5,29]) for (const e of [1,2,3]) {
            const [m,l,u] = survey(models,k,age,h,e);
            assert.ok(0 < l && l < m && m < u && u < 1);
        }
    }
});

// Numerical fixture only. Independent reference: statsmodels OLS HC3 and
// sklearn LinearRegression refitted from scratch with LeaveOneOut.
const fixture = Array.from({length:45},(_,i) => ["p"+i,"eye","v1",23+i,i%5,i%7,Math.sin(i),
    2*i+.5*(i%7)+Math.sin(i)+Math.cos(i)]);
const csv = rows => [header,...rows.map(row=>row.join(","))].join("\r\n");

test("local standardized regression, uncertainty and held-out errors agree with independent fits", () => {
    const fit = fitCSV(csv(fixture));
    near(fit.beta[2],.0445796029747);
    near(fit.margin[3],.00655158879);
    near(fit.ageError,1.62415323138);
    near(fit.fullError,.7842479154);
    assert.ok(!JSON.stringify(fit).includes("p31"));
});

test("local analysis rejects false pairing, missing measurements and unidentifiable slopes", () => {
    assert.throws(()=>fitCSV(csv([...fixture,fixture[1]])),/duplicate participant/);
    for (const [i,value,error] of [[1,"other",/one site/],[2,"v2",/one visit/],[4,"",/complete/],[7,"NaN",/complete/]]) {
        const rows = fixture.map(a=>a.slice());
        rows[0][i] = value;
        assert.throws(()=>fitCSV(csv(rows)),error);
    }
    assert.throws(()=>fitCSV(csv(fixture.map(a=>[...a.slice(0,5),a[4],...a.slice(6)]))),/dependent/);
    assert.throws(()=>fitCSV(csv(fixture.map((a,i)=>[...a.slice(0,4),Number(!i),...a.slice(5)]))),/singular/);
});
