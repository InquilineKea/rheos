"use strict";

// Different specimens. Only the directional statistics are transferred between
// coordinate systems; no microscopy pixel is treated as a matched transcript.
const MatrixExperiment = (() => {
    const end = 80, pulse = 31;
    const references = {
        occupancy: 0.90, depleted: 0.66, // Quan, Fig. 1b
        gaps: 0.12, // Huang, Fig. 3A: one example, not a group estimate
        contact: 0.78, olderContact: 0.58, olderSpread: 0.5, olderOutput: 0.32, // Varani
    };
    // Approximate nominal stress (MPa) read from Li, Figs. 21b and 22b.
    // Green-Lagrange E = 0:0.04:0.36. Overlapping traces are unresolved at low E.
    const curves = {
        x: {
            "1A": [0, .02, .05, .07, .10, .12, .15, .18, .22, .27],
            "1C": [0, .02, .05, .07, .10, .12, .14, .17, .20, .23],
        },
        y: {
            "1A": [0, .03, .05, .08, .10, .14, .17, .22, .28, .34],
            "1C": [0, .03, .08, .13, .21, .32, .46, .67, .93, 1.25],
        },
    };
    function load(strain, axis, architecture) {
        const row = curves[axis]?.[architecture];
        if (!row || !(strain >= 0 && strain <= .30)) throw RangeError("Outside load protocol");
        const green = strain + strain * strain / 2;
        const pos = green / .04, i = Math.floor(pos);
        return { green, stress: row[i] + (row[i + 1] - row[i]) * (pos - i) };
    }

    function field(data, index) {
        const { rows, origin } = data.fields[index];
        const points = rows.map(([id, x, y, total, ...values]) => {
            const genes = Object.fromEntries(data.genes.map((name, i) => [name, values[i]]));
            const { PDGFRA, SFRP2, CCDC80, C1R } = genes;
            const candidate = (PDGFRA > 0 && SFRP2 + CCDC80 + C1R > 0) || (SFRP2 > 0 && CCDC80 > 0);
            const bin = n => Math.min(data.grid - 1, Math.floor(n * data.grid / 633));
            return { id, x, y, total, genes, candidate, tile: bin(y) * data.grid + bin(x) };
        });
        const cells = points.filter(point => point.candidate);
        const count = new Uint16Array(data.grid ** 2);
        for (const c of cells) count[c.tile]++;
        return { origin, points, cells, count, grid: data.grid };
    }

    function simulate(field, slab, config) {
        const { occupancy, gaps, restoration, feedback, strain, axis, architecture, useRNA } = config;
        const { cells, grid, count } = field;
        if (!(occupancy > 0 && occupancy <= references.occupancy && gaps >= references.gaps && gaps < 1 &&
            restoration >= 0 && restoration <= 1 && feedback >= 0 && feedback <= 1 &&
            cells.length && slab[axis]?.length === grid * grid)) throw RangeError("Invalid matrix inputs");
        const { green, stress } = load(strain, axis, architecture);
        const moments = slab[axis];
        const mean = moments.reduce((a, b) => a + b) / moments.length;
        const nominal = moments.map(m => architecture === "1C" ? stress * (.2 + m) / (.2 + mean) : stress);
        // Raw counts stay immutable. These optional weights and lag rates are
        // assumptions, not estimates of protein levels or kinase activity.
        const weights = cells.map(c => useRNA ? c.genes.COL1A1 / c.total : 1);
        const rates = cells.map(c => useRNA ? .08 + .16 * c.genes.TGFBR2 / (c.genes.TGFBR2 + .01 * c.total) : .16);
        const totalWeight = weights.reduce((a, b) => a + b);
        if (!totalWeight) throw RangeError("No COL1A1 signal in the selected field");
        const tiles = count.length;
        const tileWeights = new Float64Array(tiles);
        cells.forEach((c, i) => { tileWeights[c.tile] += weights[i]; });

        function run(dose, dx, dy, keep) {
            const shifted = nominal.map((_, i) => nominal[(Math.floor(i / grid) + dy) % grid * grid + (i % grid + dx) % grid]);
            const mass = new Float64Array(tiles).fill(1);
            const support = new Float64Array(tiles), spread = new Float64Array(tiles);
            const yap = new Float64Array(tiles).fill(1), repair = new Float64Array(tiles);
            const smad = new Float64Array(cells.length).fill(1), output = new Float64Array(cells.length);
            const rows = [];
            let gap = references.gaps;
            for (let step = 0; step <= end; step++) {
                if (step === 1) {
                    mass.fill(occupancy / references.occupancy);
                    gap = gaps;
                }
                if (step === pulse) {
                    for (let j = 0; j < tiles; j++) mass[j] += dose * (1 - mass[j]);
                    gap -= dose * (gap - references.gaps);
                }
                const packing = (1 - gap) / (1 - references.gaps);
                let contact = 0, area = 0, intact = 0, stressSum = 0, tgf = 0, mech = 0, synthesis = 0;
                for (let j = 0; j < tiles; j++) {
                    const k = mass[j] * packing;
                    // Saturating, intact-normalized two-anchor support. Stress scale: 1 MPa.
                    support[j] = k * (1 + shifted[j]) / (1 + k * shifted[j]);
                    spread[j] = support[j] ** 2;
                    contact += count[j] * support[j];
                    area += count[j] * spread[j];
                    intact += count[j] * mass[j];
                    stressSum += count[j] * shifted[j] * k;
                    mech += count[j] * yap[j];
                }
                repair.fill(0);
                for (let i = 0; i < cells.length; i++) {
                    const j = cells[i].tile;
                    output[i] = (smad[i] + yap[j]) / 2;
                    synthesis += weights[i] * output[i];
                    tgf += smad[i];
                    repair[j] += output[i] * (tileWeights[j] ? weights[i] / tileWeights[j] : 1 / count[j]);
                }
                const n = cells.length;
                rows.push({
                    step, gap, occupancy: references.occupancy * intact / n,
                    support: intact / n * packing, stress: stressSum / n,
                    contact: references.contact * contact / n, spread: area / n,
                    yap: mech / n, smad: tgf / n, output: synthesis / totalWeight,
                    ...(keep && { cellOutput: output.slice(), localSpread: spread.slice(),
                        localSupport: Float32Array.from(mass, m => m * packing),
                        localStress: Float32Array.from(shifted, (value, j) => value * mass[j] * packing) }),
                });
                // A matrix pulse never directly resets either intracellular state.
                for (let i = 0; i < cells.length; i++) {
                    const target = 1 - feedback * (1 - spread[cells[i].tile]);
                    smad[i] += rates[i] * (target - smad[i]);
                }
                for (let j = 0; j < tiles; j++) {
                    const loss = feedback * (1 - spread[j]);
                    yap[j] += .32 * (1 - loss - yap[j]);
                    if (count[j]) {
                        const delta = repair[j] * (2 - mass[j]) - (1 + loss) * mass[j];
                        mass[j] = Math.min(1, Math.max(0, mass[j] + .02 * delta));
                    }
                }
            }
            return rows;
        }

        const rescue = run(restoration, 0, 0, true), control = run(0, 0, 0, true);
        // Sensitivity to an unknowable registration, not donor confidence intervals.
        const bounds = rescue.map((r, i) => {
            const gain = r.output - control[i].output;
            return { low: gain, high: gain };
        });
        for (const x of [0, 4, 8]) for (const y of [0, 4, 8]) {
            if ((!x && !y) || architecture === "1A" || !restoration || !feedback) continue;
            const a = run(restoration, x, y, false), b = run(0, x, y, false);
            bounds.forEach((range, i) => {
                const gain = a[i].output - b[i].output;
                range.low = Math.min(range.low, gain);
                range.high = Math.max(range.high, gain);
            });
        }
        return { green, stress, control, rescue, bounds };
    }

    return { references, end, pulse, field, load, simulate };
})();

if (typeof module !== "undefined") module.exports = MatrixExperiment;
