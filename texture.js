"use strict";

const DermalTexture = (() => {
    function pool(tiles) {
        function channel(key) {
            const weight = tiles.reduce((s,t)=>s+t[key].weight,0);
            function distribution(axis) {
                const bins = Array(tiles[0][key][axis].length).fill(0);
                for (const tile of tiles) {
                    const values = tile[key][axis];
                    const scale = tile[key].weight / (weight*values.reduce((a,b)=>a+b,0));
                    values.forEach((v,i)=>bins[i]+=v*scale);
                }
                return bins;
            }
            return {weight,x:distribution("x"),y:distribution("y")};
        }
        // Keep the independent pairing within each patch, even when showing
        // the full field: pooling the marginal directions first changes the null.
        const weight = tiles.reduce((s,t)=>s+t.pair.weight,0);
        const mean = k=>tiles.reduce((s,t)=>s+t.pair[k]*t.pair.weight,0)/weight;
        return {shg:channel("shg"),tpaf:channel("tpaf"),
            pair:{same:mean("same"),independent:mean("independent"),weight}};
    }

    // At axial stretch a and equal lateral stretches b, tan(theta') =
    // (b/a) tan(theta). Integrate the original acute-angle histogram.
    function cone(bins, axial, lateral) {
        const limit = Math.atan(axial/(lateral*Math.sqrt(3))) * 2*bins.length/Math.PI;
        let total = 0, inside = 0;
        for (let i=0; i<bins.length; i++) {
            total += bins[i];
            inside += bins[i]*Math.min(1,Math.max(0,limit-i));
        }
        return total ? inside/total : null;
    }

    function analyze(data, stretch) {
        const whole = data.slabs.map(pool);
        return (tile,axis,strain)=>{
            const factors = stretch(strain,axis);
            const axial = factors[axis==="x"?0:1], lateral = factors[2];
            return data.slabs.map((tiles,i)=>{
                const patch = tile===null ? whole[i] : tiles[tile];
                const alignment = key=>({
                    scan:cone(patch[key][axis],1,1),
                    model:cone(patch[key][axis],axial,lateral),
                });
                const {same,independent} = patch.pair;
                const start = i*data.slab+1, end = start+data.slab-1;
                return {start,end,shg:alignment("shg"),tpaf:alignment("tpaf"),
                    same,independent,excess:same-independent};
            });
        };
    }

    // All views and CSV bounds use the extraction script's rounded pixel edges.
    function bounds(tile,grid,side) {
        if (tile===null) return [0,0,side,side];
        const x = tile%grid, y = Math.floor(tile/grid);
        return [x,y,x+1,y+1].map(i=>Math.round(i*side/grid));
    }
    return {analyze,cone,bounds};
})();

if (typeof module !== "undefined") module.exports = DermalTexture;
