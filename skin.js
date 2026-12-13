"use strict";

// A dimensionless material model. The reference tables are deliberately not
// parameters of this model: a group mean does not identify a tissue state.
const Skin = (() => {
    const baseline = { collagen: .58, elastin: .47, hydration: .55, cells: .58 };
    const keys = Object.keys(baseline);
    const protocol = { mode: "creep", amplitude: .18, hold: 2, rest: 2, cycles: 5, fatigue: true };

    function restore(base, dose, steps) {
        const next = {};
        for (const k of keys) next[k] = base[k] + (1 - base[k]) * (dose[k] || 0);
        // Compare the same remodeling interval in every arm, including no repair.
        // Deposition into available space competes with basal loss.
        for (let i = 0; i < steps; i++) {
            next.collagen += .055 * next.cells * (.4 + .6 * next.collagen) * (1 - next.collagen)
                - .018 * next.collagen;
        }
        return next;
    }

    function material(state) {
        if (state.network) return state.network;
        const {collagen,elastin,hydration,cells} = state;
        return {
            K: .15 + .55 * collagen + .7 * elastin + .2 * (1 - hydration),
            G: .35 + .65 * (1 - elastin) + .18 * (1 - hydration),
            tau: .36 + 1.2 * (1 - hydration) + .85 * (1 - elastin),
            wear: .025 * (1 - .55 * collagen - .45 * cells),
        };
    }

    // Standard linear solid. q is the relaxed length of the Maxwell branch.
    // At each instantaneous load jump q is continuous. Between jumps the
    // analytically integrated dashpot loss is independent of display sampling.
    function probe(state, options = {}, endpointsOnly = false) {
        const p = { ...protocol, ...options };
        if (!["creep", "relax"].includes(p.mode) || !Number.isInteger(p.cycles) ||
            p.cycles < 1 || p.cycles > 100 || !(p.hold > 0 && p.rest > 0 && p.amplitude > 0)) {
            throw RangeError("Invalid loading protocol");
        }
        const mat = material(state), rows = [], cycles = [];
        let q = 0, time = 0, retained = 1, loss = 0, fatigueLoss = 0;
        for (let cycle = 1; cycle <= p.cycles; cycle++) {
            const K = mat.K * retained, G = mat.G * retained, tau = mat.tau;
            function segment(phase, duration, value, fixedStrain) {
                const eq = fixedStrain ? value : value / K;
                const rate = fixedStrain ? 1 / tau : K / ((K + G) * tau);
                const start = q, previous = loss;
                const samples = duration ? (endpointsOnly ? 1 : 36) : 0;
                const firstIndex = rows.length;
                for (let i = 0; i <= samples; i++) {
                    const dt = duration * i / (samples || 1);
                    const decay = Math.exp(-rate * dt);
                    q = eq + (start - eq) * decay;
                    const strain = fixedStrain ? value : (value + G * q) / (K + G);
                    const stress = fixedStrain ? K * strain + G * (strain - q) : value;
                    loss = previous + .5 * G * tau * rate * (start - eq) ** 2 * (1 - decay ** 2);
                    rows.push({ cycle, phase, time: time + dt, strain, stress, retained, loss, fatigueLoss,
                        energy: .5 * (K * strain ** 2 + G * (strain - q) ** 2) });
                }
                time += duration;
                return [rows[firstIndex], rows[rows.length - 1]];
            }
            const [start] = segment("rest", 0, 0, false);
            const [loaded, peak] = segment("hold", p.hold, p.amplitude, p.mode === "relax");
            const [released, end] = segment("recover", p.rest, 0, false);
            cycles.push({ peak: peak.strain, creep: peak.strain - loaded.strain,
                relaxation: 1 - peak.stress / loaded.stress, immediate: 1 - released.strain / peak.strain,
                recovery: 1 - end.strain / peak.strain, residual: end.strain,
                loss: end.loss - start.loss, halfTime: Math.LN2 * tau * (K + G) / K });
            if (p.fatigue && cycle < p.cycles) {
                const wear = Math.min(.045, mat.wear * (peak.strain / .2) ** 2);
                fatigueLoss += end.energy * wear;
                retained *= 1 - wear;
            }
        }
        return { rows, cycles, first: cycles[0], last: cycles[cycles.length - 1], loss, fatigueLoss, retained };
    }

    // Static DIC endpoints constrain the deformation, not the time course.
    // Integrate q for a half-cosine ramp and a one-second hold. Smooth the
    // instantaneous elastic jump for display over the first 250 ms of release.
    function expression(state, seconds) {
        if (seconds <= 1) return .5 - .5 * Math.cos(Math.PI * seconds);
        if (seconds <= 2) return 1;
        const { K:axial, G, tau } = material(state);
        const K = state.network?.surfaceK ?? axial;
        const qRamp = .5 + .5 * (1 + Math.exp(-1 / tau)) / (1 + (Math.PI*tau) ** 2);
        const residual = G / (K + G) * (1 - (1 - qRamp)*Math.exp(-1 / tau));
        const t = seconds - 2;
        return residual * Math.exp(-t * K / ((K + G) * tau)) +
            (1 - residual) * (1 - Math.min(1, t / .25)) ** 2;
    }

    function field(mesh) {
        const elements = mesh.tri.map(([a, b, c], i) => {
            const u = mesh.xyz[a], v = mesh.xyz[b], w = mesh.xyz[c];
            const x = v[0]-u[0], y = v[1]-u[1], z = v[2]-u[2];
            const l = w[0]-u[0], m = w[1]-u[1], n = w[2]-u[2];
            const area = Math.hypot(y*n-z*m, z*l-x*n, x*m-y*l) / 2;
            const [min, max] = mesh.strain[i];
            return { a, b, c, area, min, max, compression: Math.max(0, 1 - Math.sqrt(1 + 2 * min)) };
        });
        const median = key => {
            const sorted = elements.map(e => e[key]).sort((a,b) => a-b);
            return (sorted[Math.floor((sorted.length-1)/2)] + sorted[Math.floor(sorted.length/2)]) / 2;
        };
        const radius = mesh.xyz.reduce((r,[x,y,z,X,Y,Z]) =>
            Math.max(r,Math.hypot(x,y,z),Math.hypot(X,Y,Z)),0);
        return { elements, area: elements.reduce((sum, e) => sum + e.area, 0),
            min: median("min"), max: median("max"), radius };
    }

    function folds(field, state, fraction) {
        const threshold = .012 + .045 * state.hydration + .02 * (state.network?.support ?? state.collagen);
        let area = 0, total = 0, squared = 0;
        // For a shallow sinusoidal fold, excess length ~ (pi*A/wavelength)^2.
        // Report A/wavelength; there is no measured wrinkle wavelength here.
        const amplitudes = field.elements.map(e => {
            const excess = Math.max(0, e.compression * fraction - threshold);
            const amplitude = Math.sqrt(excess) / Math.PI;
            if (amplitude > 0) area += e.area;
            total += amplitude * e.area;
            squared += amplitude**2 * e.area;
            return amplitude;
        });
        return { threshold, amplitudes, coverage: area / field.area, mean: total / field.area,
            rms:Math.sqrt(squared/(2*field.area)) };
    }

    return { baseline, keys, protocol, restore, material, probe, expression, field, folds };
})();

if (typeof module !== "undefined") module.exports = Skin;
