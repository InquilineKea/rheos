/* Finite Fourier model. The browser and the headless experiments share this solver. */
"use strict";

function createFluid(dimensions) {
    const spatial = dimensions === 3;
    const DT = 0.025;
    const STRIDE = 4;
    const SAMPLE = DT * STRIDE;
    const WINDOW = 121;
    const HORIZON = 4;
    const TAU = 2 * Math.PI;
    const presets = {
        balanced: { links: 0.6, feedback: 0.7, memory: 0.65, loss: 0.6, noise: 0.35, drive: 1 },
        rigid:    { links: 1, feedback: 0.85, memory: 1, loss: 1, noise: 0, drive: 1 },
        noisy:    { links: 0.3, feedback: 0.9, memory: 0.55, loss: 0.8, noise: 1, drive: 1 },
        noiseOnly: { links: 0, feedback: 0, memory: 0, loss: 0, noise: 1, drive: 1 },
        stable:   { links: 0, feedback: 0, memory: 0, loss: 0, noise: 0, drive: 1 },
    };

    // Keep one member of each conjugate pair. In 3D there are two transverse
    // polarizations per wave vector; each has a real cosine/sine pair.
    const modes = [];
    const cutoff = spatial ? 2.25 : 3.75;
    for (let z = 0; z <= (spatial ? 2 : 0); z++) {
        for (let y = z ? -2 : 0; y <= 3; y++) {
            for (let x = z || y ? -3.5 : 0.5; x <= 3.5; x += 0.5) {
                const r = Math.hypot(x, y), k = Math.hypot(r, z);
                if (k > cutoff) continue;
                const mode = { x, y, z, k, i: 2 * modes.length };
                if (!spatial) {
                    modes.push(mode);
                    continue;
                }
                const horizontal = r ? [y / r, -x / r, 0] : [1, 0, 0];
                const vertical = r ? [z * x / (k * r), z * y / (k * r), -r / k] : [0, 1, 0];
                modes.push({ ...mode, e: horizontal, pol: 0 });
                modes.push({ ...mode, i: mode.i + 2, e: vertical, pol: 1 });
            }
        }
    }
    const M = 2 * modes.length;
    const vector = () => new Float64Array(M);
    const norm2 = v => v.reduce((s, x) => s + x * x, 0);
    const distance = (a, b) => {
        let d = 0;
        for (let i = 0; i < M; i++) d += (a[i] - b[i]) ** 2;
        return Math.sqrt(d);
    };
    const target = vector();
    const band = vector();
    const wave = vector();
    for (const { x, y, z, k, i, pol } of modes) {
        wave[i] = wave[i + 1] = k;
        band[i] = band[i + 1] = Math.exp(-(((k - 1.86) / 0.58) ** 2));
        // A broad circulation task, distinct from the phase-independent active band.
        const planar = {
            "1.5,1": 0.65, "-1.5,1": 0.61, "0,2": 0.34, "2,0": 0.29,
            "-0.5,1": 0.22, "1,2": 0.16, "-2,1": 0.22,
        }[`${x},${y}`] || 0;
        const rolls = {
            "1.5,0,1,1": 0.52, "-1.5,0,1,1": 0.47, "0,1,1,1": 0.35,
            "1,1,1,0": 0.32, "-1,-1,1,0": 0.28, "0,2,0,1": 0.23,
        }[`${x},${y},${z},${pol}`] || 0;
        const amplitude = (spatial ? 0.072 : 0.14) * band[i] + (!z && !pol ? planar : rolls);
        target[i] = amplitude * Math.cos(3.72 * i + 0.21 * i * i);
        target[i + 1] = amplitude * Math.sin(3.72 * i + 0.21 * i * i);
    }
    const targetNorm = Math.sqrt(norm2(target));
    for (let i = 0; i < M; i++) target[i] /= targetNorm;
    // Translate the pattern by pi/3 along x without changing its spectrum.
    const shifted = vector();
    for (const { i, x } of modes) {
        const c = Math.cos(x * Math.PI / 3), s = Math.sin(x * Math.PI / 3);
        shifted[i] = c * target[i] - s * target[i + 1];
        shifted[i + 1] = s * target[i] + c * target[i + 1];
    }

    // In 2D advect normalized vorticity. In 3D project -(u.grad)u onto
    // transverse velocity modes, eliminating pressure and allowing vortex stretching.
    const triads = [];
    const signed = modes.flatMap(p => [1, -1].map(s => ({
        ...p, x: s * p.x, y: s * p.y, z: s * p.z, s,
    })));
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const gradient = (p, q) => p.e[0] * q.x + p.e[1] * q.y + p.e[2] * q.z;
    for (const k of modes) {
        for (const p of signed) {
            for (const q of signed) {
                if (q.i <= p.i || p.x + q.x !== k.x || p.y + q.y !== k.y || p.z + q.z !== k.z) continue;
                const c = spatial
                    ? (gradient(p, q) * dot(q.e, k.e) + gradient(q, p) * dot(p.e, k.e)) / Math.SQRT2
                    : (p.y * q.x - p.x * q.y) * (q.k ** 2 - p.k ** 2) / (Math.SQRT2 * p.k * q.k * k.k);
                if (Math.abs(c) > 1e-14) triads.push({ i: k.i, a: p.i, b: q.i, c, ps: p.s, qs: q.s });
            }
        }
    }
    function advect(q, out) {
        for (let j = 0; j < triads.length; j++) {
            const { i, a, b, c, ps, qs } = triads[j];
            const ar = q[a], ai = ps * q[a + 1], br = q[b], bi = qs * q[b + 1];
            const real = c * (ar * br - ai * bi), sine = c * (ar * bi + br * ai);
            // 3D differentiation adds -i to the complex product (a - i b).
            out[i] += spatial ? -sine : real;
            out[i + 1] += spatial ? real : sine;
        }
    }

    function parameters(age, settings) {
        const { links, feedback, memory, loss, noise, drive } = settings;
        const crosslinks = age * links;
        const modulus = 0.014 + 0.14 * crosslinks;
        const tau = 0.4 + 3.6 * age * memory;
        const gain = 1.12 * (1 - age * feedback);
        const susceptibility = (0.68 + 4 * age * noise) * (settings.forcingScale ?? 1);
        const damping = vector(), access = vector(), force = vector();
        for (let i = 0; i < M; i++) {
            const k = wave[i];
            const blocked = 14 * (age * loss) ** 2 * (k / 3) ** 4;
            access[i] = 1 / (1 + blocked);
            damping[i] = 0.09 + (0.035 + 0.045 * crosslinks) * k * k + 0.14 * blocked;
            force[i] = susceptibility * Math.sqrt(access[i] / M);
        }
        return { age, modulus, tau, gain, susceptibility, drive, damping, access, force, goal: target };
    }

    // A local, linear response assay with transport and active force replayed.
    // Blocks are [-d, -Gk; k, -1/tau], B=[gain*access, 0]'. We integrate
    // the squared velocity impulse response, not the variance of spontaneous noise.
    function response(p) {
        const b = 1 / p.tau;
        let gap = Infinity, control = 0;
        for (const { i, k } of modes) {
            const g = p.gain * p.access[i], d = p.damping[i] + g;
            const delta = ((d - b) / 2) ** 2 - p.modulus * k * k;
            gap = Math.min(gap, (d + b) / 2 - Math.sqrt(Math.max(0, delta)));
            const r = Math.sqrt(Math.abs(delta));
            // Midpoint quadrature over two time units, using exp(A t)_{11}.
            for (let j = 0; j < 64; j++) {
                const t = (j + 0.5) / 32;
                const c = delta < 0 ? Math.cos(r * t) : Math.cosh(r * t);
                const s = r < 1e-9 ? t : (delta < 0 ? Math.sin(r * t) : Math.sinh(r * t)) / r;
                const v = g * Math.exp(-(d + b) * t / 2) * (c + (b - d) * s / 2);
                control += v * v / 32;
            }
        }
        return { gap, control: control / modes.length };
    }

    class State {
        constructor(seed) {
            this.seed = seed >>> 0;
            this.q = vector();
            this.h = vector();
            this.z = vector();
            this.dq = vector();
            this.dh = vector();
            this.midQ = vector();
            this.midH = vector();
            for (let i = 0; i < M; i += 2) {
                this.gaussianPair(this.z, i);
                this.gaussianPair(this.q, i);
            }
            for (let i = 0; i < M; i++) this.q[i] *= 0.015;
        }

        random() {
            this.seed = (this.seed + 0x6d2b79f5) >>> 0;
            let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        }

        gaussianPair(v, i, retain = 0, sigma = 1) {
            const r = sigma * Math.sqrt(-2 * Math.log(1 - this.random()));
            const phi = TAU * this.random();
            v[i] = retain * v[i] + r * Math.cos(phi);
            v[i + 1] = retain * v[i + 1] + r * Math.sin(phi);
        }

        copy() {
            const twin = new State(0);
            twin.seed = this.seed;
            twin.q.set(this.q);
            twin.h.set(this.h);
            twin.z.set(this.z);
            return twin;
        }

        energy(p) {
            return 0.5 * (norm2(this.q) + p.modulus * norm2(this.h));
        }

        evaluate(q, h, p, measure) {
            let speed2 = 0;
            for (let i = 0; i < M; i++) speed2 += q[i] * q[i];
            const pump = 1.12 * p.drive / (1 + 1.35 * speed2);
            let heat = 0, power = 0, expense = 0;
            for (let i = 0; i < M; i++) {
                const a = pump * band[i] * p.access[i] * q[i];
                const f = p.gain * p.access[i] * (p.goal[i] - q[i]);
                const n = p.force[i] * this.z[i];
                this.dq[i] = a + f + n - p.damping[i] * q[i] - p.modulus * wave[i] * h[i];
                this.dh[i] = wave[i] * q[i] - h[i] / p.tau;
                if (measure) {
                    heat += p.damping[i] * q[i] ** 2 + p.modulus * h[i] ** 2 / p.tau;
                    power += (a + f + n) * q[i];
                    expense += Math.max(0, a * q[i]) + Math.max(0, f * q[i]) + Math.max(0, n * q[i]);
                }
            }
            advect(q, this.dq);
            if (measure) return { heat, power, expense };
        }

        step(p, dt = DT) {
            // External colored forcing: exact OU update, held during each RK2 step.
            const rho = Math.exp(-dt / 0.28), sigma = Math.sqrt(1 - rho * rho);
            for (let i = 0; i < M; i += 2) this.gaussianPair(this.z, i, rho, sigma);
            this.evaluate(this.q, this.h, p, false);
            for (let i = 0; i < M; i++) {
                this.midQ[i] = this.q[i] + 0.5 * dt * this.dq[i];
                this.midH[i] = this.h[i] + 0.5 * dt * this.dh[i];
            }
            const rates = this.evaluate(this.midQ, this.midH, p, true);
            for (let i = 0; i < M; i++) {
                this.q[i] += dt * this.dq[i];
                this.h[i] += dt * this.dh[i];
            }
            return rates;
        }

        kick(x = TAU, y = Math.PI, amplitude = 1, z = Math.PI) {
            const impulse = vector();
            for (const { i, x: a, y: b, z: c, k, pol } of modes) {
                const weight = Math.exp(-0.105 * k * k);
                const phase = a * x + b * y + c * z;
                if (spatial) {
                    if (pol) continue;
                    const horizontal = weight * Math.hypot(a, b) / k;
                    impulse[i] = horizontal * Math.sin(phase);
                    impulse[i + 1] = -horizontal * Math.cos(phase);
                } else {
                    impulse[i] = weight * Math.cos(phase);
                    impulse[i + 1] = weight * Math.sin(phase);
                }
            }
            const scale = amplitude / Math.sqrt(norm2(impulse));
            for (let i = 0; i < M; i++) this.q[i] += scale * impulse[i];
        }
    }

    function statistics(samples) {
        const n = samples.length;
        if (n < 3) return { activity: null, dimension: null, correlation: null };
        const mean = vector(), acf = new Float64Array(n);
        for (const q of samples) {
            for (let i = 0; i < M; i++) mean[i] += q[i] / n;
        }
        const centered = samples.map(q => {
            const v = vector();
            for (let i = 0; i < M; i++) v[i] = q[i] - mean[i];
            return v;
        });
        // The sample Gram and spatial covariance matrices have the same
        // nonzero spectrum. One pass also gives every lag of the vector ACF.
        let trace2 = 0;
        for (let a = 0; a < n; a++) {
            for (let b = 0; b <= a; b++) {
                const v = centered[a], w = centered[b];
                let dot = 0;
                for (let i = 0; i < M; i++) dot += v[i] * w[i];
                acf[a - b] += dot;
                trace2 += (a === b ? 1 : 2) * dot * dot;
            }
        }
        if (acf[0] < 1e-16) return { activity: 0, dimension: null, correlation: null };
        let correlation = null, prev = 1;
        for (let lag = 1; lag <= n / 2; lag++) {
            const c = acf[lag] * n / ((n - lag) * acf[0]);
            if (c <= 1 / Math.E) {
                correlation = SAMPLE * (lag - 1 + (prev - 1 / Math.E) / (prev - c));
                break;
            }
            prev = c;
        }
        return { activity: Math.sqrt(acf[0] / n), dimension: acf[0] ** 2 / trace2, correlation };
    }

    function snapshot(state, p) {
        let alignment = 0, organized = 0;
        const speed2 = norm2(state.q);
        for (let i = 0; i < M; i++) {
            alignment += p.goal[i] * state.q[i];
            organized += band[i] * state.q[i] ** 2;
        }
        const { heat, power, expense } = state.evaluate(state.q, state.h, p, true);
        return {
            speed: Math.sqrt(speed2), energy: state.energy(p), entropy: heat, power, expense,
            order: speed2 ? organized / speed2 : 0,
            error: distance(state.q, p.goal), alignment: speed2 ? alignment / Math.sqrt(speed2) : 0,
        };
    }

    class Run {
        constructor(seed, settings, age = 0) {
            this.seed = seed;
            this.state = new State(seed);
            this.samples = [];
            this.steps = 0;
            this.spent = 0;
            this.work = 0;
            this.dissipated = 0;
            this.recovery = null;
            this.probeTime = null;
            this.shadow = null;
            this.settings = { ...settings };
            this.p = parameters(age, settings);
            this.initial = this.state.energy(this.p);
        }

        configure(age, settings = this.settings) {
            this.settings = { ...settings };
            const next = parameters(age, settings);
            this.work += 0.5 * (next.modulus - this.p.modulus) * norm2(this.state.h);
            this.p = next;
        }

        perturb(x, y, z) {
            this.shadow = this.state.copy();
            this.state.kick(x, y, 1, z);
            if (this.samples.length) this.samples[this.samples.length - 1] = this.state.q.slice();
            this.work += this.state.energy(this.p) - this.shadow.energy(this.p);
            this.delta = distance(this.state.q, this.shadow.q);
            this.probeTime = 0;
            this.recovery = 0;
        }

        advance() {
            for (let j = 0; j < STRIDE; j++) {
                const rates = this.state.step(this.p);
                this.spent += DT * rates.expense;
                this.work += DT * rates.power;
                this.dissipated += DT * rates.heat;
                if (this.shadow) this.shadow.step(this.p);
            }
            this.steps++;
            if (this.shadow) {
                this.probeTime = Math.round(this.probeTime / SAMPLE + 1) * SAMPLE;
                this.recovery = 1 - distance(this.state.q, this.shadow.q) / this.delta;
                if (this.probeTime >= HORIZON) this.shadow = null;
            }
            this.samples.push(this.state.q.slice());
            if (this.samples.length > WINDOW) this.samples.shift();
        }

        read() {
            const { age, modulus, tau, gain, susceptibility } = this.p;
            return {
                time: this.steps * SAMPLE, seed: this.seed, dimensions, age, ...this.settings,
                modulus, tau, gain, susceptibility, ...snapshot(this.state, this.p),
                ...statistics(this.samples), ...response(this.p),
                recovery: this.recovery, probeTime: this.probeTime, spent: this.spent,
                work: this.work, dissipated: this.dissipated,
                residual: this.state.energy(this.p) - this.initial - this.work + this.dissipated,
            };
        }
    }

    // Fixed-age comparison: equal prehistory within each old/treated pair and
    // common random numbers in every arm. Never reuse the perturbed traces for activity.
    function* trialStages(seed, settings, arms = [
        { arm: "Young", age: 0 }, { arm: "Aged", age: 1 },
        { arm: "Rejuvenated", age: 1, repair: 0.4 },
    ]) {
        const results = [];
        for (const { arm, age, settings: profile = settings, repair, capture } of arms) {
            const run = new Run(seed, profile, age);
            for (let i = 0; i < 380; i++) {
                if (i === 200 && repair != null) run.configure(repair);
                run.advance();
                if (i % 50 === 49) yield;
            }
            const result = run.read();
            if (capture) capture(run.state.copy(), run.p);
            const commanded = run.state.copy();
            const alternate = { ...run.p, goal: shifted };
            run.perturb();
            const reference = run.shadow;
            for (let i = 0; i < HORIZON / SAMPLE; i++) {
                run.advance();
                for (let j = 0; j < STRIDE; j++) commanded.step(alternate);
            }
            let projection = 0;
            for (let i = 0; i < M; i++) {
                projection += (commanded.q[i] - reference.q[i]) * (shifted[i] - target[i]);
            }
            const switchGain = projection / distance(shifted, target) ** 2;
            results.push({ arm, ...result, switchGain, recovery: run.recovery, probeTime: run.probeTime });
        }
        return results;
    }

    function trial(seed, settings) {
        const stages = trialStages(seed, settings);
        let step;
        do { step = stages.next(); } while (!step.done);
        return step.value;
    }

    return {
        DT, SAMPLE, WINDOW, HORIZON, TAU, M, dimensions, modes, presets, State, Run, trial, trialStages,
        parameters, statistics, response, snapshot, advect, norm2, distance, target,
    };
}

const Fluid = createFluid(2);
if (typeof module !== "undefined") module.exports = { ...Fluid, Fluid3D: createFluid(3) };
