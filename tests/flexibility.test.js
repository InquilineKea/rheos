"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const data = require("../flex-data");
const F = require("../flexibility");

const near = (a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);

test("offline solver reproduces the independently fitted human test, not the held-out curve",()=>{
    const {prediction,mae,nullMae} = F.calibration(data);
    prediction.forEach((v,i)=>near(v,data.fit.prediction[i],1e-6));
    assert.equal(data.fit.testErrors.length,4);
    near(mae,.47152,.0001);
    near(nullMae,.47177,.0001);
    assert.ok(prediction[data.fit.time.indexOf(4)]>data.fit.test[data.fit.time.indexOf(4)]);
});

test("all material cases balance, keep their mass, and retain fixed grip nodes in tangent modes",()=>{
    assert.equal(data.atlas,require("../mechanics-data").atlas);
    assert.equal(data.cases.length,32);
    for (const path of data.cases) {
        near(path.mass,1);
        assert.ok(path.rows.every(r=>r.minJ>0 && r.residual<1e-8 && r.recruited>=0 && r.recruited<=1));
        if (!path.elastic) assert.ok(path.rows.every(r=>r.recoil===0));
        assert.ok(path.modes.error<1e-6);
        const m = F.spectrum(path);
        assert.ok(m.values.every(v=>v>0) && m.effective>1 && m.effective<=m.values.length);
        near(m.shares.reduce((a,b)=>a+b),1);
        const geometry = F.geometry(data,path), axis = path.axis==="x"?0:1;
        const base = geometry(0), warped = geometry(.10,0,55);
        assert.equal(warped.length,833);
        for (const [n,point] of warped.entries()) {
            assert.ok(point.every(Number.isFinite));
            if (Math.abs(base[n][axis])===data.size[axis]/2) {
                point.forEach((v,i)=>near(v,base[n][i]*(i===axis?1.1:1)));
            }
        }
    }
});

test("equal force creeps, equal displacement relaxes, and zero-force recovery dissipates stored work",()=>{
    for (const path of data.cases) for (const mode of ["force","extension"]) {
        const {rows,last,curve} = F.simulate(data,path,{mode,cycles:2});
        const {ramp,hold,release,rest} = last;
        if (mode==="force") {
            near(hold.force,ramp.force);
            assert.ok(hold.strain>ramp.strain);
        } else {
            near(hold.strain,ramp.strain);
            assert.ok(hold.force<ramp.force);
        }
        near(rest.force,0);
        near(release.work,rest.work);
        assert.ok(rest.strain>0 && rest.strain<release.strain && rest.storage<release.storage);
        assert.ok(rest.dissipation>0 && rows.every((r,i)=>!i || r.dissipation>=rows[i-1].dissipation-1e-8));
        near(curve.inverse(curve.force(.133)),.133);
        assert.throws(()=>curve.inverse(1e5),RangeError);
    }
});

test("turning off viscous branches removes creep, hysteresis and residual strain",()=>{
    const elastic = {...data,fit:{...data.fit,prony:[1,0,0,.75,10]}};
    for (const path of data.cases) for (const mode of ["force","extension"]) {
        const {rows,last} = F.simulate(elastic,path,{mode,strain:.25,ramp:8,release:1});
        near(last.hold.force,last.ramp.force);
        near(last.rest.strain,0);
        near(last.rest.work,0);
        assert.ok(rows.every(r=>Math.abs(r.dissipation)<1e-10));
    }
});
