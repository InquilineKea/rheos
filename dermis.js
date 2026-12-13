"use strict";

// A fibroblast occupies each node. Each edge represents a local population of
// collagen fibrils, not a single molecule. Masses are relative to young tissue.
const Dermis = (() => {
    const turn = Math.LN2 / 15;
    const loss = Math.log(82 / 56) / 55;
    const defaults = { intrinsic: 1, feedback: 1, glycation: 1 };
    const mean = (items, read) => items.reduce((sum, item) => sum + read(item), 0) / items.length;

    function rng(seed) {
        return () => {
            seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
    }

    function patch(seed = 42) {
        const random = rng(seed);
        const nodes = [], edges = [];
        const jitter = () => (random() - 0.5) * 0.76;
        for (let k = 0; k < 3; k++) {
            for (let j = 0; j < 4; j++) {
                for (let i = 0; i < 6; i++) {
                    nodes.push({
                        x: (i - 2.5 + (i === 0 || i === 5 ? 0 : jitter())) * 1.25,
                        y: j - 1.5 + jitter(), z: (k - 1 + jitter()) * 0.85,
                        id: nodes.length, face: i === 0 ? -1 : i === 5 ? 1 : 0,
                        pace: 0.65 + 0.7 * random(), incident: [],
                    });
                }
            }
        }
        for (const a of nodes) {
            for (const b of nodes.slice(a.id + 1)) {
                const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
                const length = Math.hypot(dx, dy, dz);
                // A connected backbone plus oblique contacts across all three layers.
                const d = b.id - a.id;
                const axial = d === 24 || (d === 6 && a.id % 24 < 18) || (d === 1 && a.id % 6 < 5);
                if (!axial && (length > 1.95 || random() > 0.23)) continue;
                const id = edges.length;
                const weight = (0.1 + (dx / length) ** 2) / length;
                edges.push({ id, a: a.id, b: b.id, weight, rate: turn * (0.65 + random() * 0.7) });
                a.incident.push(id);
                b.incident.push(id);
            }
        }
        return { nodes, edges, seed };
    }

    function initial(net) {
        return {
            net, age: 25, capacity: new Float64Array(net.nodes.length).fill(1),
            intact: new Float64Array(net.edges.length).fill(1),
            linked: new Float64Array(net.edges.length),
            debris: Float64Array.from(net.edges, e => e.rate / 0.5),
        };
    }

    function copy(s) {
        return { ...s, capacity: s.capacity.slice(), intact: s.intact.slice(),
            linked: s.linked.slice(), debris: s.debris.slice() };
    }

    function cells(s, params) {
        return s.net.nodes.map(({ id, incident }) => {
            const scaffold = mean(incident, i => s.intact[i]);
            const contact = Math.min(1, 2 * scaffold / (1 + scaffold));
            // Spreading requires support on two sides. Signaling is treated as
            // fast relative to matrix turnover, not as a measured concentration.
            const spread = contact ** 2;
            const signal = 1 - params.feedback * (1 - spread);
            // Gain chosen to approximately match the old-group contact fraction.
            const mmp = 1 + params.feedback * (1 - spread) * 0.86;
            return { contact: 0.78 * contact, spread, signal, mmp,
                capacity: s.capacity[id], synthesis: s.capacity[id] * signal };
        });
    }

    function step(s, params, dt) {
        const activity = cells(s, params);
        for (const { id, a, b, rate } of s.net.edges) {
            const x = activity[a], y = activity[b];
            const c = s.intact[id], g = s.linked[id];
            const production = (x.synthesis + y.synthesis) / 2;
            const mmp = (x.mmp + y.mmp) / 2;
            // New fibrils occupy vacant matrix faster. Glycation transfers mass
            // within the intact pool. Proteolysis moves material into debris.
            const made = dt * rate * production * (2 - c);
            const cleaved = dt * rate * mmp * c;
            s.linked[id] += dt * (0.018 * params.glycation * (c - g) - rate * mmp * g);
            s.intact[id] += made - cleaved;
            s.debris[id] += cleaved - dt * s.debris[id] * 0.5;
        }
        for (const n of s.net.nodes) s.capacity[n.id] *= Math.exp(-dt * loss * n.pace * params.intrinsic);
        s.age += dt;
    }

    function series(net, params, divisions = 8) {
        const state = initial(net);
        const years = [copy(state)];
        for (let year = 26; year <= 80; year++) {
            for (let i = 0; i < divisions; i++) step(state, params, 1 / divisions);
            years.push(copy(state));
        }
        return years;
    }

    function springs(s) {
        return Float64Array.from(s.net.edges, e => e.weight * (s.intact[e.id] + 0.6 * s.linked[e.id]));
    }

    // Scalar mechanical probe on the actual 3D connectivity. Clamp the left and
    // right faces to 0 and 1, relax interior displacements, then measure reaction.
    function load(s) {
        const { nodes, edges } = s.net;
        const u = Float64Array.from(nodes, n => n.x / 6.25 + 0.5);
        const k = springs(s);
        for (let pass = 0; pass < 400; pass++) {
            let change = 0;
            for (const n of nodes) {
                if (n.face) continue;
                let sum = 0, weight = 0;
                for (const i of n.incident) {
                    const e = edges[i];
                    sum += k[i] * u[e.a === n.id ? e.b : e.a];
                    weight += k[i];
                }
                if (!weight) continue;
                const delta = sum / weight - u[n.id];
                u[n.id] += 1.4 * delta;
                change = Math.max(change, Math.abs(delta));
            }
            if (change < 1e-9) break;
        }
        const forces = k.map((v, i) => v * (u[edges[i].b] - u[edges[i].a]));
        const reaction = nodes.map(n => n.incident.reduce((v, i) =>
            v + (edges[i].a === n.id ? -forces[i] : forces[i]), 0));
        const stiffness = nodes.reduce((sum, n) => sum + (n.face === 1 ? reaction[n.id] : 0), 0);
        return { stiffness, forces, reaction, u };
    }

    function measure(s, params) {
        const active = cells(s, params);
        const intact = mean(s.intact, v => v);
        return {
            intact, glycatedFraction: mean(s.linked, v => v) / intact,
            fragments: mean(s.debris, v => v), capacity: mean(active, c => c.capacity),
            contact: mean(active, c => c.contact), spread: mean(active, c => c.spread),
            synthesis: mean(active, c => c.synthesis), mmp: mean(active, c => c.mmp),
        };
    }

    function swap(state, young, arm) {
        const s = copy(state);
        if (arm === "cells" || arm === "both") s.capacity.set(young.capacity);
        if (arm === "matrix" || arm === "both") {
            s.intact.set(young.intact);
            s.linked.set(young.linked);
            s.debris.set(young.debris);
        }
        return s;
    }

    function cut(s, cell) {
        for (const i of s.net.nodes[cell].incident) {
            const severed = s.intact[i] * 0.65;
            s.debris[i] += severed;
            s.intact[i] -= severed;
            s.linked[i] *= 0.35;
        }
    }

    // Matched twins isolate the injury from ongoing turnover and aging. A gain
    // in stiffness is not necessarily a gain in collagen or repair capacity.
    function challenge(state, params, cell) {
        const twin = copy(state), damaged = copy(state);
        cut(damaged, cell);
        const rows = [];
        for (let year = 0; year <= 5; year++) {
            if (year) {
                for (let i = 0; i < 8; i++) {
                    step(twin, params, 0.125);
                    step(damaged, params, 0.125);
                }
            }
            const reference = load(twin).stiffness, stiffness = load(damaged).stiffness;
            const gap = reference - stiffness;
            rows.push({ year, reference, stiffness, gap, recovery: year ? 1 - gap / rows[0].gap : 0,
                state: copy(damaged) });
        }
        return rows;
    }
    // Fast mechanical assay with remodeling frozen. Identical external forces
    // drive both patches. A separate, noise-free command shortens each bundle's
    // rest projection in proportion to the spreading of its attached cells.
    function motion(s, params, seed = 17) {
        const { nodes, edges } = s.net;
        const random = rng(seed), active = cells(s, params);
        const k = springs(s);
        const u = new Float64Array(nodes.length), force = new Float64Array(nodes.length);
        const dt = 0.04, trace = [];
        const free = nodes.filter(n => !n.face);
        let sum = 0;
        for (let tick = 0; tick < 800; tick++) {
            force.fill(0);
            for (const e of edges) {
                const f = k[e.id] * (u[e.b] - u[e.a]);
                force[e.a] += f;
                force[e.b] -= f;
            }
            let norm = 0;
            for (const n of free) {
                u[n.id] += dt * force[n.id] + Math.sqrt(12 * dt) * (random() - 0.5);
                norm += u[n.id] ** 2;
            }
            if (tick >= 200) {
                sum += norm;
                if (tick % 4 === 0) trace.push(Math.sqrt(norm / free.length));
            }
        }
        // Reciprocity: projecting the contractile rest-length changes onto
        // the equilibrated unit-stretch forces gives the net clamp reaction.
        const { forces } = load(s);
        const traction = edges.reduce((v, e) => {
            const shortening = (nodes[e.b].x - nodes[e.a].x) * (active[e.a].spread + active[e.b].spread) / 2;
            return v + forces[e.id] * shortening;
        }, 0);
        return { rms: Math.sqrt(sum / (600 * free.length)), traction, trace };
    }
    return { defaults, rng, patch, initial, copy, cells, step, series, load, measure, swap, cut, challenge, motion };
})();

if (typeof module !== "undefined") module.exports = Dermis;
