"use strict";

// The only empirical mortality inputs are the NCHS tables. The physiological
// model and the optional change in hazard are explicit counterfactuals.
const Longevity = ((tables) => {
    const defaults = {
        population: "total", intervention: "slow", start: 55, effect: 0.5,
        matrixShare: 0.4, mortalityShare: 0.25, halfLife: 10,
    };

    function physiology(matrix, feedbackLoss, diffusion, matrixShare) {
        // Approximate DOSI time scales: 2 weeks at 40 and 8 at 90.
        // Interpolate rates, not times. Neither compartment is a biomarker measurement.
        const loss = feedbackLoss + matrixShare * (matrix - feedbackLoss);
        const rate = 0.5 - 0.375 * loss;
        return {
            matrix, feedbackLoss, diffusion, rate, tau: 1 / rate,
            rms: Math.sqrt(diffusion / rate),
            recovery4: 1 - Math.exp(-4 * rate),
            weeks90: Math.log(10) / rate,
        };
    }

    function simulate(settings = {}) {
        const options = { ...defaults, ...settings };
        const { population, intervention, start, effect, matrixShare, mortalityShare, halfLife } = options;
        const table = tables[population];
        const rows = [];
        let matrix = 0, feedbackLoss = 0, diffusion = 0.5;
        let survival = 1, scenarioSurvival = 1;
        let years = 0, scenarioYears = 0;
        for (let age = 40; age <= 100; age++) {
            const burden = Math.min(1, (age - 40) / 50);
            const base = physiology(burden, burden, 0.5, matrixShare);
            if (age === start) {
                if (intervention === "matrix") matrix *= 1 - effect;
                if (intervention === "feedback") feedbackLoss *= 1 - effect;
                if (intervention === "noise") diffusion *= 1 - effect;
            }
            const scenario = physiology(matrix, feedbackLoss, diffusion, matrixShare);
            // From the 90th birthday onward use the same conditional mortality
            // for both arms. Do not extrapolate a resilience singularity.
            const ratio = age < 90 ? 1 + mortalityShare * (scenario.rms ** 2 / base.rms ** 2 - 1) : 1;
            const q = table.q[age - 40] ?? null;
            const scenarioQ = ratio === 1 ? q : -Math.expm1(ratio * Math.log1p(-q));
            rows.push({ age, base, scenario, survival, scenarioSurvival, q, scenarioQ, ratio });
            if (age === 100) break;
            // Uniformly distributed deaths within each annual interval, as in the adult life table.
            years += survival * (1 - q / 2);
            scenarioYears += scenarioSurvival * (1 - scenarioQ / 2);
            survival *= 1 - q;
            scenarioSurvival *= 1 - scenarioQ;

            // Slower accumulation changes future increments, not existing burden.
            // A single repair pulse instead leaves a deficit that halves every H years.
            const next = Math.min(1, (age + 1 - 40) / 50);
            const retain = 2 ** (-1 / halfLife);
            const slowing = intervention === "slow" && age >= start ? effect : 0;
            const drift = (next - burden) * slowing;
            matrix = next - ((burden - matrix) * (intervention === "matrix" ? retain : 1) + drift);
            feedbackLoss = next - ((burden - feedbackLoss) * (intervention === "feedback" ? retain : 1) + drift);
        }
        // e100 includes all remaining person-years in the open 100+ interval.
        years += survival * table.tail;
        scenarioYears += scenarioSurvival * table.tail;
        return { rows, years, scenarioYears, options, table };
    }

    // Exact weekly Ornstein-Uhlenbeck transitions. Use the same innovation in
    // each arm; the paired no-pulse trajectory removes it from the response.
    function challenge(row, seed) {
        const states = [row.base, row.scenario].map(p => {
            const keep = Math.exp(-p.rate);
            return { keep, scale: p.rms * Math.sqrt(1 - keep ** 2), x: 0 };
        });
        function uniform() {
            seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
            return (seed + 0.5) / 4294967296;
        }
        return Array.from({ length: 27 }, (_, week) => {
            const z = Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
            const [base, scenario] = states.map(s => {
                if (week) s.x = s.keep * s.x + s.scale * z;
                const response = s.keep ** week;
                return { response, unshocked: s.x, shocked: s.x + 3 * response };
            });
            return { week, base, scenario };
        });
    }

    // A one-way analogy, not an estimator of mortality or human tissue properties.
    function fluidArm(label, p, preset) {
        return {
            arm: label,
            age: 1,
            settings: {
                ...preset, links: preset.links * p.matrix, memory: preset.memory * p.matrix,
                loss: preset.loss * p.matrix, feedback: preset.feedback * p.feedbackLoss,
                noise: preset.noise * p.feedbackLoss, forcingScale: Math.sqrt(p.diffusion / 0.5),
            },
        };
    }

    return { defaults, simulate, challenge, fluidArm };
})(typeof module !== "undefined" ? require("./life-tables.js") : LifeTables);

if (typeof module !== "undefined") module.exports = Longevity;
