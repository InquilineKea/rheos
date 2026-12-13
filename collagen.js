"use strict";

// The tensile model is restricted to the actual test interval. Its parameters
// are specimen measurements, not functions of age. The reported half-stress
// strain is deliberately excluded so it can check the shape of the curve.
const Collagen = (() => {
    function fit(sample) {
        const { e1, e2, maxStress, maxStrain } = sample;
        if (e1 == null) return null;
        const residual = maxStress - e1 * maxStrain;
        const power = (e2 - e1) * maxStrain / residual;
        if (!(residual > 0 && power > 1)) return null;
        function stress(strain) {
            if (!(strain >= 0 && strain <= maxStrain)) throw new RangeError("Outside measured strain range");
            return e1 * strain + residual * (strain / maxStrain) ** power;
        }
        let lo = 0, hi = maxStrain;
        for (let i = 0; i < 44; i++) {
            const mid = (lo + hi) / 2;
            if (stress(mid) < maxStress / 2) lo = mid;
            else hi = mid;
        }
        return { stress, halfStrain: (lo + hi) / 2 };
    }

    function evaluate(samples) {
        const errors = [];
        for (const sample of samples) {
            const model = fit(sample);
            if (model) errors.push(Math.abs(model.halfStrain - sample.midStrain));
        }
        return { count: errors.length, mae: errors.reduce((a, b) => a + b, 0) / errors.length };
    }

    // Fraction of an axial distribution within +/-30 degrees of the load.
    // F = diag(axial, lateral) rotates the in-plane directions. Pull the
    // angular cutoff back through F so each bin contributes its actual overlap.
    function alignedFraction(bins, axial = 1, lateral = 1) {
        if (!(axial > 0 && lateral > 0)) throw new RangeError("Stretches must be positive");
        const cutoff = Math.atan(Math.tan(Math.PI / 6) * axial / lateral);
        const limit = cutoff * bins.length / Math.PI;
        const total = bins.reduce((a, b) => a + b, 0);
        return bins.reduce((sum, weight, i) => {
            const distance = Math.min(i, bins.length - 1 - i);
            return sum + weight * Math.min(1, Math.max(0, limit - distance));
        }, 0) / total;
    }

    function deformation(initial, strain, width) {
        if (!(strain >= 0.1 && strain <= 0.4)) throw new RangeError("Outside the S22 imaging interval");
        const axial = (1 + strain) / 1.1;
        const lateral = width === "fixed" ? 1 : 1 / Math.sqrt(axial);
        return { axial, lateral, predicted: alignedFraction(initial, axial, lateral) };
    }

    function alignment(profiles, width) {
        return Object.entries(profiles).map(([key, bins]) => ({
            strain: Number(key) / 100, observed: alignedFraction(bins),
            predicted: deformation(profiles[10], Number(key) / 100, width).predicted,
        }));
    }

    return { fit, evaluate, alignedFraction, deformation, alignment };
})();

if (typeof module !== "undefined") module.exports = Collagen;
