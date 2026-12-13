"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {createHash} = require("node:crypto");
const {join} = require("node:path");
const {skinStretch} = require("../collagen");
const {analyze,cone,bounds} = require("../texture");
const data = require("../texture-data");

const profile = analyze(data,skinStretch);
const near = (a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);

test("paired texture estimates cover the shipped atlas exactly once",()=>{
    const bytes = readFileSync(join(__dirname,"../sources/dermis-atlas.jpg"));
    assert.equal(createHash("sha256").update(bytes).digest("hex"),data.atlas);
    assert.equal(data.slabs.length*data.slab,192);
    const hits = new Uint8Array(224*224);
    for (let i=0; i<data.grid**2; i++) {
        const [x,y,x1,y1] = bounds(i,data.grid,224);
        for (let row=y; row<y1; row++) for (let col=x; col<x1; col++) hits[224*row+col]++;
    }
    assert.ok(hits.every(v=>v===1));
    for (const tiles of data.slabs) {
        assert.equal(tiles.length,data.grid**2);
        for (const {shg,tpaf,pair} of tiles) {
            assert.ok(shg.weight>0 && tpaf.weight>0 && pair.weight>0);
            for (const bins of [shg.x,shg.y,tpaf.x,tpaf.y]) {
                assert.equal(bins.length,45);
                assert.ok(bins.every(v=>v>=0));
                near(bins.reduce((a,b)=>a+b),100000,23);
            }
        }
    }
});

test("3D cone on isotropic directions follows solid angle, not planar alignment",()=>{
    const bins = Array.from({length:45},(_,i)=>Math.cos(i*Math.PI/90)-Math.cos((i+1)*Math.PI/90));
    near(cone(bins,1,1),1-Math.sqrt(3)/2);
    near(cone(bins,Math.sqrt(3),1),1-Math.SQRT1_2,.0002);
    assert.equal(cone([0,0],1,1),null);
});

test("only modeled alignment changes under pull; pairing and scan alignment stay fixed",()=>{
    for (const axis of ["x","y"]) {
        for (const tile of [null,...data.slabs[0].keys()]) {
            const initial = profile(tile,axis,0);
            profile(tile,axis,.30).forEach((r,i)=>{
                assert.equal(initial[i].same,r.same);
                assert.equal(initial[i].independent,r.independent);
                assert.ok(r.same>=0 && r.same<=1 && r.independent>=0 && r.independent<=1);
                for (const channel of ["shg","tpaf"]) {
                    near(initial[i][channel].model,r[channel].scan);
                    assert.ok(r[channel].model>=r[channel].scan && r[channel].model<=1);
                }
            });
        }
    }
});

test("whole-field control preserves each patch's own directional bias",()=>{
    const axis = {weight:1,x:[1,0,0],y:[0,0,1]};
    const patch = (weight,same,independent)=>({shg:axis,tpaf:axis,pair:{weight,same,independent}});
    const sample = {slab:12,slabs:[[patch(3,.9,.8),patch(1,.1,.6)]]};
    const [r] = analyze(sample,skinStretch)(null,"y",.2);
    near(r.same,.7);
    near(r.independent,.75);
    near(r.excess,-.05);
    const [first] = profile(null,"x",.15);
    near(first.same,.75934,.00001);
    near(first.independent,.66253,.00001);
    near(first.shg.scan,.08854,.00001);
    near(first.tpaf.model,.23115,.00001);
});
