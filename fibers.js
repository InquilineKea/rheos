"use strict";

// The S22 histogram is a direction template only. All architecture edits and
// material constants below are hypotheses, not properties inferred from S22.
function createFiberModel(skin, data) {
    const labels = { alignment:"Alignment toward X", fragmentation:"Fragmentation",
        links:"Crosslink density", crimp:"Mean crimp strain", turnover:"Turnover per step",
        coupling:"Elastin coupling" };
    const arms = { reference:"Baseline", quantity:"Quantity only", structure:"Architecture only", paired:"Both" };
    const start = { alignment:0, fragmentation:.38, links:.7, crimp:.085, turnover:.01, coupling:.35 };
    const target = { alignment:.25, fragmentation:.14, links:.4, crimp:.055, turnover:.05, coupling:.8 };
    const density = data.samples.find(sample => sample.id === "S22").density;
    const densities = data.samples.map(sample=>sample.density);
    const range = [Math.min(...densities),Math.max(...densities)];
    const angles = data.s22Angles[10];
    const total = angles.reduce((a,b)=>a+b);
    const bins = angles.map((w,i)=>({angle:Math.PI*(i+.5)/angles.length,weight:w/total}));
    const wavelength = 8; // mm, same assumed wavelength as the cheek wave templates

    function defaults() {
        return {density, added:range[1]-density, angle:0, drag:true, start:{...start}, target:{...target}};
    }

    function orientation(angle, alignment) {
        return Math.atan2((1-.95*alignment)*Math.sin(angle), Math.cos(angle));
    }

    function recruitment(extension,crimp) {
        return extension <= 1e-12 ? 0 : crimp ? Math.min(1,extension/(2*crimp)) : 1;
    }

    // The angular projection is fixed throughout an equilibrium solve.
    function projections(f,angle) {
        return bins.map(bin=>Math.cos(orientation(bin.angle,f.alignment)-angle*Math.PI/180)**2);
    }

    // With slack uniformly distributed on [0,2c], integrate the tension-only
    // spring response exactly.
    function pull(f, angle, strain, directions=projections(f,angle)) {
        let recruited = 0, stress = 0;
        for (let i=0; i<bins.length; i++) {
            const bin = bins[i], projection = directions[i];
            const extension = strain * projection;
            const taut = recruitment(extension,f.crimp);
            recruited += bin.weight * taut;
            stress += bin.weight * projection * taut * (extension - f.crimp*taut);
        }
        const connected = f.density * (1-f.broken);
        return {recruited, stress:strain*f.ground + 4*connected*(.55+1.3*f.links)*stress};
    }

    function equilibrium(f, angle, stress) {
        const directions = projections(f,angle);
        let lo = 0, hi = stress/f.ground;
        for (let i=0; i<32; i++) {
            const mid = (lo+hi)/2;
            if (pull(f,angle,mid,directions).stress < stress) lo = mid;
            else hi = mid;
        }
        return (lo+hi)/2;
    }

    function tissue(settings, arm, base, steps, protocol) {
        const {density, added, angle, start, target} = settings;
        const shape = arm === "structure" || arm === "paired" ? target : start;
        const mass = arm === "quantity" || arm === "paired" ? density+added : density;
        if (!Object.hasOwn(arms,arm) || !(mass > 0 && mass <= 1 && angle >= 0 && angle <= 90) ||
            !Number.isInteger(steps) || steps < 0 ||
            !Object.keys(labels).every(k => shape[k] >= 0 && shape[k] <= 1)) {
            throw RangeError("Invalid collagen comparison");
        }
        const {elastin,hydration,cells} = base;
        // Balanced exchange: replacing a broken segment reconnects it, but
        // synthesis always equals removal. No arm gains mass through turnover.
        const exchanged = 1 - Math.exp(-shape.turnover*cells*steps);
        const broken = shape.fragmentation*(1-exchanged);
        const connected = mass*(1-broken);
        const transfer = elastin*shape.coupling*connected;
        const ground = .15 + .2*(1-hydration) + .55*elastin + .48*transfer;
        const f = {...shape,density:mass,angle,broken,exchanged,ground};
        const strain = protocol.mode === "relax" ? protocol.amplitude : equilibrium(f,angle,protocol.amplitude);
        const response = pull(f,angle,strain);
        // Freeze the secant for the entire cyclic test, so the analytic SLS
        // energy and loss accounting remains valid through unloading.
        const K = response.stress/strain;
        const trapping = settings.drag ? connected*shape.links**2 : 0;
        const G = .35 + .65*(1-elastin) + .18*(1-hydration) + .85*trapping + .28*mass*broken;
        const tau = .36 + 1.2*(1-hydration) + .85*(1-elastin) + 2*trapping;
        const wear = .025*(1-.45*cells)*(1-.55*connected) + .012*trapping;
        const kx = pull(f,0,.15).stress/.15, ky = pull(f,90,.15).stress/.15;
        const surfaceK = Math.sqrt(kx*ky);
        const network = {...f,K,G,tau,wear,drag:settings.drag,referenceStrain:strain,recruited:response.recruited,
            kx,ky,surfaceK,support:(surfaceK-ground+.48*transfer)/.75,
            sag:equilibrium(f,90,.04)};
        return {collagen:mass,elastin,hydration,cells,network};
    }

    function compare(settings, base, steps, protocol, field) {
        return Object.keys(arms).map(arm => {
            const state = tissue(settings,arm,base,steps,protocol);
            const probe = skin.probe(state,protocol);
            const fold = skin.folds(field,state,1);
            return {arm,state,probe,fold};
        });
    }

    // Exact Shapley attribution for the architecture-only contrast. Averaging
    // the marginal effect over every edit order splits interactions fairly
    // without assigning any of the simultaneous density change to architecture.
    function drivers(settings, evaluate) {
        const names = Object.keys(labels);
        const changed = names.filter(k=>settings.start[k]!==settings.target[k]);
        const n = changed.length;
        const sizes = [];
        const scores = Array.from({length:1<<n},(_,mask)=>{
            const target = {...settings.start};
            let count = 0;
            for (let i=0; i<n; i++) if (mask & (1<<i)) {
                const key = changed[i];
                target[key] = settings.target[key];
                count++;
            }
            sizes.push(count);
            return evaluate({...settings,target});
        });
        const factorial = [1];
        for (let i=1; i<=n; i++) factorial.push(i*factorial[i-1]);
        return names.map(key=>{
            const i = changed.indexOf(key);
            let share = 0;
            if (i<0) return {key,share,alone:0};
            const bit = 1<<i;
            for (let mask=0; mask<scores.length; mask++) {
                if (mask & bit) continue;
                const k = sizes[mask];
                share += (scores[mask|bit]-scores[mask])*factorial[k]*factorial[n-1-k]/factorial[n];
            }
            return {key,share,alone:scores[bit]-scores[0]};
        });
    }

    // At fixed strain the stress is affine in density, including ground
    // coupling. Invert that line without extrapolating the simulated arms.
    function match(settings, base, steps, strain) {
        const protocol = {mode:"relax",amplitude:strain};
        const ref = tissue(settings,"reference",base,steps,protocol).network;
        const goal = tissue(settings,"structure",base,steps,protocol).network;
        const intercept = .15 + .2*(1-base.hydration) + .55*base.elastin;
        const gain = ref.K-intercept;
        if (gain < 1e-10) return Math.abs(goal.K-intercept) < 1e-10 ? settings.density : null;
        if (Math.abs(goal.K-ref.K)<1e-12) return settings.density;
        return settings.density*((goal.K-intercept)/gain);
    }

    return {arms,labels,bins,defaults,orientation,recruitment,pull,tissue,compare,drivers,match,wavelength,range};
}

if (typeof module !== "undefined") module.exports = createFiberModel;
