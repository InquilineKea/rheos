"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {field,project} = require("../mechanics");
const data = require("../mechanics-data");
const texture = require("../texture-data");

test("every solved load uses the registered volume and satisfies the imposed mean strain",()=>{
    assert.equal(data.atlas,texture.atlas);
    assert.deepEqual(data.shape,[texture.grid,texture.grid,texture.slabs.length]);
    assert.deepEqual(data.cases.map(c=>c.tpafRatio),[0,.25,.5]);
    for (const scenario of data.cases) for (const axis of ["x","y"]) {
        assert.equal(scenario[axis].length,30);
        for (let percent=1; percent<=30; percent++) {
            const r = field(data,axis,percent,scenario.tpafRatio);
            assert.ok(r.residual < 1e-8 && r.minJ>0 && r.maxJ>=1);
            assert.ok(r.energy>0 && r.energy<r.uniformEnergy);
            assert.ok(r.low.strain<percent/100 && r.peak.strain>percent/100);
            const mean = r.cells.reduce((s,c)=>s+c.strain,0)/r.cells.length;
            assert.ok(Math.abs(mean-percent/100)<1e-12);
            assert.ok(r.cells.every(c=>[...c.F,c.energy,c.stress].every(Number.isFinite)));
        }
    }
    assert.throws(()=>field(data,"x",14.8),RangeError);
    assert.throws(()=>field(data,"x",15,.17),RangeError);
});

test("material positions round-trip through the volume and projected sheet at maximum stretch",()=>{
    for (const scenario of data.cases) for (const axis of ["x","y"]) {
        const r = field(data,axis,30,scenario.tpafRatio);
        for (let i=0; i<=12; i++) for (let j=0; j<=12; j++) for (let k=0; k<=32; k++) {
            const p = [i/12,j/12,k/32], q = r.forward(...p);
            if (p.some(x=>x===0 || x===1)) assert.deepEqual(q,p);
            const back = r.inverse(...q,[]);
            const projected = r.inverse(q[0],q[1],p[2],[],true);
            for (const point of [back,projected]) {
                assert.ok(point.every((v,d)=>Math.abs(v-p[d])<1e-6));
            }
        }
    }
});

test("zero load leaves image pixels intact and X/Y peaks belong to different patches",()=>{
    const image = {width:32,height:32,data:Uint8ClampedArray.from({length:4096},(_,i)=>i%4===3?255:i%239)};
    const zero = field(data,"x",0);
    assert.ok(zero.cells.every(c=>!c.strain && !c.stress && !c.energy));
    assert.deepEqual(project(zero,image,.5),image.data);
    const x = field(data,"x",15), y = field(data,"y",15);
    assert.notEqual(x.peak.id,y.peak.id);
    assert.notDeepEqual(project(y,image,.5),image.data);
    assert.deepEqual(project(x,image,0),image.data);
});
