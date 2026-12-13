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

    // A relative uniaxial stretch with equal transverse contractions preserves
    // volume. Its reference is set by the caller, not by the donor's age.
    function skinStretch(strain, axis) {
        if (!(strain >= 0 && strain <= 0.30) || !["x", "y"].includes(axis)) {
            throw new RangeError("Invalid added skin stretch");
        }
        const axial = 1 + strain, lateral = 1 / Math.sqrt(axial);
        return axis === "x" ? [axial, lateral, lateral] : [lateral, axial, lateral];
    }

    // Estimate in-plane texture directions perpendicular to the cyan image
    // gradient. Ignore the two join lines in each direction of the 3x3 mosaic.
    function sectionDirections(rgba, side) {
        const x = new Float64Array(180), y = new Float64Array(180);
        const signal = i => rgba[i * 4 + 1] + rgba[i * 4 + 2];
        const seam = i => Math.abs(i - side / 3) < 2 || Math.abs(i - 2 * side / 3) < 2;
        for (let row = 1; row < side - 1; row++) {
            if (seam(row)) continue;
            for (let col = 1; col < side - 1; col++) {
                if (seam(col)) continue;
                const i = row * side + col;
                const dx = signal(i + 1) - signal(i - 1);
                const dy = signal(i + side) - signal(i - side);
                const weight = dx * dx + dy * dy;
                if (!weight) continue;
                const angle = Math.atan2(dx, -dy) * 180 / Math.PI;
                const bin = Math.floor((angle + 180) % 180);
                x[bin] += weight;
                y[(bin + 90) % 180] += weight;
            }
        }
        return { x, y };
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

    return { fit, evaluate, alignedFraction, deformation, alignment, skinStretch, sectionDirections };
})();

if (typeof module !== "undefined") module.exports = Collagen;
