"use strict";

// One gripped coordinate; static shape functions come from the nonlinear FE
// path. N and mJ refer to the fitted 20 mm test, never to the tiny image box.
const Flexibility = (() => {
    const gap = 20;
    const mean = a=>a.reduce((s,v)=>s+v,0)/a.length;
    const protocol = {mode:"extension",strain:.20,force:.6,ramp:4,hold:30,release:1,rest:12,cycles:1};

    function select(data,axis,mask,elastic) {
        const path = data.cases.find(c=>c.axis===axis && c.mask===mask && c.elastic===elastic);
        if (!path) throw new RangeError("No matching gripped solution");
        return path;
    }

    function backbone(data,path) {
        const gain = data.fit.prony[0], step = data.step;
        const loads = [0,...path.rows.map(r=>gain*r.force)], areas = [0];
        for (let i=1; i<loads.length; i++) {
            if (!(loads[i]>loads[i-1])) throw new RangeError("Nonmonotone reaction");
            areas.push(areas[i-1]+.5*step*(loads[i-1]+loads[i]));
        }
        const limit = (loads.length-1)*step;
        function interval(e) {
            if (!(e>=-1e-10 && e<=limit+1e-10)) throw new RangeError("Beyond the gripped path");
            return Math.min(loads.length-2,Math.max(0,Math.floor(e/step)));
        }
        function force(e) {
            const i = interval(e);
            return loads[i]+(loads[i+1]-loads[i])*(e/step-i);
        }
        function inverse(load) {
            if (load< -1e-10 || load>loads.at(-1)+1e-10) throw new RangeError("Force exceeds solved extension range");
            let i = 1;
            while (i<loads.length-1 && loads[i]<load) i++;
            return step*(i-1+(load-loads[i-1])/(loads[i]-loads[i-1]));
        }
        function potential(e) {
            const i = interval(e);
            return areas[i]+.5*(loads[i]+force(e))*(e-i*step);
        }
        function value(e,key) {
            const i = interval(e), a = path.rows[i-1]?.[key] ?? 0;
            return a+(path.rows[i][key]-a)*(e/step-i);
        }
        return {force,inverse,potential,value,limit,loads};
    }

    function simulate(data,path,options={}) {
        const p = {...protocol,...options};
        if (!["extension","force"].includes(p.mode) || !Number.isInteger(p.cycles) ||
            p.cycles<1 || p.cycles>10 || ![p.hold,p.ramp,p.release,p.rest,p.force,p.strain].every(v=>v>0 && Number.isFinite(v))) {
            throw new RangeError("Invalid loading protocol");
        }
        const curve = backbone(data,path);
        const [,g1,g2,t1,t2] = data.fit.prony;
        const arms = [{g:g1,tau:t1,z:0},{g:g2,tau:t2,z:0}];
        const rows = [], cycles = [];
        let e = 0, force = 0, time = 0, memoryWork = 0, elastic = 0;
        function record(phase,cycle) {
            // z is an exponentially filtered backbone force. The convex
            // potential relative to inverse(z) is the recoverable branch energy.
            const potential = curve.potential(e);
            let storage = potential;
            for (const a of arms) {
                const relaxed = curve.inverse(a.z);
                storage -= a.g*(curve.potential(relaxed)+a.z*(e-relaxed));
            }
            // Integrate the elastic part exactly, even across FE path knots.
            const work = (potential-memoryWork)*gap;
            storage *= gap;
            rows.push({time,phase,cycle,strain:e,force,work,storage,dissipation:work-storage,
                recruited:curve.value(e,"recruited"),peak:curve.value(e,"peak")});
        }
        function stage(name,cycle,duration,imposed,target) {
            const from = imposed==="extension"?e:force, steps = Math.ceil(duration/data.fit.dt);
            const dt = duration/steps, begin = time;
            // Exact exponential update under a piecewise-linear change of
            // instantaneous backbone force. In force control solve for its
            // endpoint, then invert the monotonic FE reaction, without clipping.
            let slope = 1;
            for (const a of arms) {
                a.decay = Math.exp(-dt/a.tau);
                a.b = -Math.expm1(-dt/a.tau)*a.tau/dt;
                slope -= a.g*(1-a.b);
            }
            for (let i=1; i<=steps; i++) {
                const command = i===steps ? target : from+(target-from)*i/steps;
                let offset = 0;
                for (const a of arms) {
                    a.memory = a.decay*a.z+(a.b-a.decay)*elastic;
                    offset += a.g*a.memory;
                }
                elastic = imposed==="force" ? (command+offset)/slope : curve.force(command);
                const nextE = imposed==="force" ? curve.inverse(elastic) : command;
                const nextF = imposed==="force" ? command : slope*elastic-offset;
                if (force===0 && nextF===0) {
                    // At free recovery external work is exactly zero.
                    memoryWork += curve.potential(nextE)-curve.potential(e);
                } else {
                    memoryWork += .5*(curve.force(e)-force+elastic-nextF)*(nextE-e);
                }
                for (const a of arms) a.z = a.memory+(1-a.b)*elastic;
                e = nextE;
                force = nextF;
                time = begin+dt*i;
                record(name,cycle);
            }
            return rows.at(-1);
        }
        record("Start",0);
        for (let cycle=1; cycle<=p.cycles; cycle++) {
            const target = p.mode==="force"?p.force:p.strain;
            const ramp = stage("Ramp",cycle,p.ramp,p.mode,target);
            const hold = stage("Hold",cycle,p.hold,p.mode,target);
            const release = stage("Release",cycle,p.release,"force",0);
            const rest = stage("Recovery",cycle,p.rest,"force",0);
            cycles.push({ramp,hold,release,rest,recovered:1-rest.strain/hold.strain});
        }
        return {path,curve,rows,cycles,last:cycles.at(-1),options:p};
    }

    function spectrum(path) {
        const values = path.modes.values;
        const weights = values.map(v=>1/v);
        const compliance = weights.reduce((s,v)=>s+v,0);
        const shares = weights.map(v=>v/compliance);
        return {values,shares,compliance,effective:1/shares.reduce((s,v)=>s+v*v,0)};
    }

    function calibration(data) {
        const {fit} = data;
        const paths = ["x","y"].map(axis=>simulate(data,select(data,axis,0,1)));
        const prediction = fit.time.map(t=>mean(paths.map(s=>s.rows[Math.round(t/fit.dt)].force)));
        return {prediction,mae:mean(fit.testErrors),nullMae:mean(fit.nullErrors)};
    }

    function decode(text) {
        return Uint8Array.from(atob(text),s=>s.charCodeAt(0));
    }
    function geometry(data,path) {
        const [nx,ny,nz] = data.shape;
        const axis = path.axis==="x"?0:1, points = [];
        const displacements = path.rows.map(r=>new Int16Array(decode(r.u).buffer));
        const vectors = new Int8Array(decode(path.modes.vectors).buffer);
        for (let k=0; k<=nz; k++) for (let j=0; j<=ny; j++) for (let i=0; i<=nx; i++) {
            points.push([i/nx-.5,j/ny-.5,k/nz-.5].map((v,d)=>v*data.size[d]));
        }
        return (strain,mode=0,amplitude=0)=>{
            const t = strain/data.step, i = Math.min(displacements.length-1,Math.floor(t));
            return points.map((pos,n)=>pos.map((v,d)=>{
                const k = n*3+d, u = displacements[i-1]?.[k] ?? 0;
                const vector = vectors[mode*points.length*3+k]/127;
                return v*(d===axis?1+strain:1)+(u+(displacements[i][k]-u)*(t-i))/100 + vector*amplitude;
            }));
        };
    }
    return {gap,protocol,select,backbone,simulate,calibration,spectrum,geometry};
})();

if (typeof module !== "undefined") module.exports = Flexibility;
