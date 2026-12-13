"use strict";

// Row-major 3x3 matrices. All stresses and energies use an arbitrary reference
// shear modulus, not a conversion of tensile or indentation measurements.
const TensorLab = (() => {
    const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const transpose = a => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
    const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
    const mul = (a, b) => a.map((_, i) => {
        const r = i - i % 3, c = i % 3;
        return a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6];
    });
    function adjugate([a, b, c, d, e, f, g, h, i]) {
        return [e*i-f*h, c*h-b*i, b*f-c*e, f*g-d*i, a*i-c*g, c*d-a*f, d*h-e*g, b*g-a*h, a*e-b*d];
    }
    function det(a) {
        const b = adjugate(a);
        return a[0] * b[0] + a[1] * b[3] + a[2] * b[6];
    }
    function inverse(a) {
        const adj = adjugate(a);
        const d = a[0] * adj[0] + a[1] * adj[3] + a[2] * adj[6];
        if (Math.abs(d) < 1e-12) throw RangeError("Singular transform");
        return adj.map(v => v / d);
    }

    function principal(a) {
        // Symmetric 3x3 eigenvalues from the normalized deviatoric tensor.
        const q = (a[0] + a[4] + a[8]) / 3;
        const d = a.map((v, i) => v - I[i] * q);
        const p = Math.sqrt(dot(d, d) / 6);
        if (p < 1e-12) return [q, q, q];
        const phi = Math.acos(Math.max(-1, Math.min(1, det(d.map(v => v / p)) / 2))) / 3;
        const hi = q + 2 * p * Math.cos(phi), lo = q + 2 * p * Math.cos(phi + 2 * Math.PI / 3);
        return [hi, 3 * q - hi - lo, lo];
    }

    // The six controls specify an endpoint. Log interpolation preserves J=1
    // along the entire path whenever the endpoint is isochoric.
    function path([x, y, z, xy, xz, yz]) {
        const normal = [x, y, z], shear = [xy, xz, yz];
        if (!normal.every(e => e >= -.4 && e <= .6) || !shear.every(e => Math.abs(e) <= .8)) {
            throw RangeError("Outside tensor loading limits");
        }
        const logs = normal.map(Math.log1p);
        const limit = Math.min(2, ...logs.map(a => a ? Math.log(a > 0 ? 1.6 : .6) / a : Infinity),
            ...shear.map(a => .8 / Math.abs(a)));
        function at(t) {
            const [a, b, c] = logs.map(v => Math.exp(v * t));
            return {
                F: [a, t * xy, t * xz, 0, b, t * yz, 0, 0, c],
                derivative: [a * logs[0], xy, xz, 0, b * logs[1], yz, 0, 0, c * logs[2]],
            };
        }
        return { limit, at };
    }

    function material(snapshot, state, plane) {
        const { slab, field } = snapshot;
        const fibers = plane ? plane.map(([x, y, w]) => [x, y, 0, w * state.support])
            : slab.axes.map(([x, y, z], j) => {
                const len = Math.hypot(x, y, z);
                return [x / len, y / len, z / len, state.localSupport[j] * field.count[j] / field.cells.length];
            }).filter(n => n[3] > 0);
        return { k: state.support, fibers };
    }

    // Direction-resolved fiber term of the Cauchy stress. Does not include
    // isotropic pressure or the statistical weight of the tile in the field.
    function localFiber({ F, J }, axis, k) {
        const length = Math.hypot(...axis);
        const vector = [0, 3, 6].map(i => dot(F.slice(i, i + 3), axis) / length);
        const squared = dot(vector, vector);
        return { vector, stretch: Math.sqrt(squared), tension: 6 * k * Math.max(0, squared - 1) * squared / J };
    }

    function response(F, { k, fibers }) {
        const J = det(F);
        if (!(J > 0)) throw RangeError("Inverted or degenerate deformation");
        const log = Math.log(J), it = transpose(inverse(F));
        let energy = k * (.5 * (dot(F, F) - 3) - log + 5 * log ** 2);
        const P = F.map((v, i) => k * (v + (10 * log - 1) * it[i]));
        let recruited = 0, total = 0;
        for (const [x, y, z, w] of fibers) {
            const u = F[0]*x + F[1]*y + F[2]*z;
            const v = F[3]*x + F[4]*y + F[5]*z;
            const a = F[6]*x + F[7]*y + F[8]*z;
            const extension = u*u + v*v + a*a - 1;
            total += w;
            if (extension <= 1e-12) continue;
            recruited += w;
            energy += 1.5 * w * extension ** 2;
            const b = 6 * w * extension;
            for (let j = 0; j < 3; j++) {
                const q = b * (j === 0 ? x : j === 1 ? y : z);
                P[j] += u * q;
                P[j + 3] += v * q;
                P[j + 6] += a * q;
            }
        }
        return { P, J, energy, recruited: total ? recruited / total : null };
    }

    function compare(inputs, fraction, materials, match) {
        const route = path(inputs);
        if (!(fraction >= 0 && fraction <= 1)) throw RangeError("Invalid load fraction");
        function solve(mat, t) {
            const { F, derivative } = route.at(t);
            const result = response(F, mat);
            return { ...result, F, t, reaction: dot(result.P, derivative) };
        }
        const target = solve(materials[0], fraction).reaction;
        return materials.map((mat, i) => {
            let r = solve(mat, fraction), capped = false;
            if (i && match && Math.abs(r.reaction - target) > 1e-10) {
                let lo = 0, hi = route.limit;
                r = solve(mat, hi);
                if (r.reaction < target - 1e-10) capped = true;
                else {
                    for (let n = 0; n < 30; n++) {
                        r = solve(mat, (lo + hi) / 2);
                        if (r.reaction < target) lo = r.t;
                        else hi = r.t;
                    }
                }
            }
            const ft = transpose(r.F);
            const E = mul(ft, r.F).map((v, j) => .5 * (v - I[j]));
            const sigma = mul(r.P, ft).map(v => v / r.J);
            const pressure = (sigma[0] + sigma[4] + sigma[8]) / 3;
            const dev = sigma.map((v, j) => v - pressure * I[j]);
            return { ...r, capped, E, sigma, strains: principal(E), mises: Math.sqrt(1.5 * dot(dev, dev)) };
        });
    }

    return { mul, transpose, inverse, principal, material, localFiber, path, response, compare };
})();

if (typeof module !== "undefined") module.exports = TensorLab;
