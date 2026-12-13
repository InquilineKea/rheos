"use strict";

const DermalMechanics = (() => {
    // Data store only free-node corrections to the affine solution. Boundary
    // nodes have exactly zero correction, not a separate fit per tile.
    function field(data,axis,percent,ratio=.25) {
        if (!["x","y"].includes(axis) || !Number.isInteger(percent) || percent<0 || percent>30) {
            throw RangeError("Use a solved X or Y stretch from 0 to 30 percent");
        }
        const scenario = data.cases.find(c=>c.tpafRatio===ratio);
        if (!scenario) throw RangeError("No equilibrium data for this reinforcement ratio");
        const load = percent ? scenario[axis][percent-1] : null;
        return reconstruct(data,axis,percent,ratio,load);
    }

    function reconstruct(data,axis,percent,ratio,load) {
        const [nx,ny,nz] = data.shape, [width,height,depth] = [nx+1,ny+1,nz+1];
        const stride = [4,4*width,4*width*height], axial = axis==="x"?0:1;
        const scales = data.shape.map((_,i)=>i===axial?1+percent/100:1/Math.sqrt(1+percent/100));
        const lengths = data.size.map((d,i)=>d*scales[i]);
        const grid = new Float32Array(width*height*depth*4);
        const node = (x,y,z)=>x*stride[0]+y*stride[1]+z*stride[2];
        let maxShift = 0, maxZ = 0, index = 0;
        if (load) {
            for (let z=1; z<nz; z++) for (let y=1; y<ny; y++) for (let x=1; x<nx; x++) {
                const n = node(x,y,z);
                maxShift = Math.max(maxShift,Math.hypot(load.u[index],load.u[index+1],load.u[index+2]));
                for (let i=0; i<3; i++) grid[n+i] = load.u[index++]/lengths[i];
                maxZ = Math.max(maxZ,Math.abs(grid[n+2]));
            }
        }
        const cells = [];
        for (let z=0; z<nz; z++) for (let y=0; y<ny; y++) for (let x=0; x<nx; x++) {
            // For trilinear shape functions, the central gradient equals
            // the reference-volume average. Report F_aa - 1, not |F a| - 1.
            const F = [scales[0],0,0,0,scales[1],0,0,0,scales[2]];
            const center = [0,0,0];
            for (let k=0; k<8; k++) {
                const a = k&1, b = (k>>1)&1, c = k>>2;
                const n = node(x+a,y+b,z+c);
                for (let i=0; i<3; i++) {
                    const u = grid[n+i]*lengths[i];
                    center[i] += u/8;
                    F[3*i] += (2*a-1)*u*nx/(4*data.size[0]);
                    F[3*i+1] += (2*b-1)*u*ny/(4*data.size[1]);
                    F[3*i+2] += (2*c-1)*u*nz/(4*data.size[2]);
                }
            }
            const id = cells.length;
            cells.push({id,x,y,z,F,center,strain:F[4*axial]-1,
                stress:load?.stress[id] ?? 0, energy:load?.energy[id] ?? 0});
        }

        function offset(x,y,z,out) {
            const u = Math.min(nx,Math.max(0,x*nx)), v = Math.min(ny,Math.max(0,y*ny));
            const w = Math.min(nz,Math.max(0,z*nz));
            const i = Math.min(nx-1,Math.floor(u)), j = Math.min(ny-1,Math.floor(v));
            const k = Math.min(nz-1,Math.floor(w)), base = node(i,j,k);
            const s = u-i, t = v-j, r = w-k;
            out[0] = out[1] = out[2] = 0;
            for (let corner=0; corner<8; corner++) {
                const a = corner&1, b = (corner>>1)&1, c = corner>>2;
                const n = base+a*stride[0]+b*stride[1]+c*stride[2];
                const weight = (a?s:1-s)*(b?t:1-t)*(c?r:1-r);
                for (let m=0; m<3; m++) out[m] += weight*grid[n+m];
            }
        }
        function forward(x,y,z) {
            const d = [0,0,0];
            offset(x,y,z,d);
            return [x+d[0],y+d[1],z+d[2]];
        }
        function inverse(x,y,z,out,project=false) {
            let a=x,b=y,c=z;
            for (let i=0; i<6; i++) {
                offset(a,b,c,out);
                a=x-out[0]; b=y-out[1];
                if (!project) c=z-out[2];
            }
            out[0]=a; out[1]=b; out[2]=c;
            return out;
        }
        const peak = cells.reduce((a,b)=>a.strain>=b.strain?a:b);
        const low = cells.reduce((a,b)=>a.strain<=b.strain?a:b);
        const energy = cells.reduce((s,c)=>s+c.energy,0)/cells.length;
        return {cells,low,peak,energy,maxShift,maxZ,grid,forward,inverse,axis,percent,ratio,
            shape:data.shape,uniformEnergy:load?.uniformEnergy ?? 0,
            residual:load?.residual ?? 0,minJ:load?.minJ ?? 1,maxJ:load?.maxJ ?? 1};
    }

    // Project the same material section onto XY. Do not sample a different
    // depth when the material sheet bows out of the image plane.
    function project(solution,pixels,z) {
        const {width:w,height:h,data} = pixels;
        const out = new Uint8ClampedArray(data.length), point = [0,0,0];
        for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
            solution.inverse((x+.5)/w,(y+.5)/h,z,point,true);
            const u = Math.min(w-1,Math.max(0,point[0]*w-.5)), v = Math.min(h-1,Math.max(0,point[1]*h-.5));
            const i = Math.min(w-2,Math.floor(u)), j = Math.min(h-2,Math.floor(v));
            const a = u-i, b = v-j, n = 4*(i+j*w);
            for (let k=0; k<3; k++) {
                out[4*(y*w+x)+k] = (1-b)*((1-a)*data[n+k]+a*data[n+k+4])+
                    b*((1-a)*data[n+k+4*w]+a*data[n+k+4*w+4]);
            }
            out[4*(y*w+x)+3]=255;
        }
        return out;
    }
    return {field,reconstruct,project};
})();

if (typeof module !== "undefined") module.exports = DermalMechanics;
