"""Repeated image-based dermis loading. Run python -m sources.solve_fatigue.

All cycle and degradation coefficients are illustrative, not clinical rates.
"""

import json

import numpy as np

from sources.solve_dermis import (
    PROTOTYPES, ROOT, SHA256, SHAPE, SIZE, Mesh, equilibrium, image_material, stretch,
)


FAMILIES = len(PROTOTYPES)
PRE, POST = 20, 10
ONSET, SCALE, RATE = .05, .10, .02
ELASTIC_WEIGHT = .25


def release(material, f, rate=RATE):
    """Lose mass by peak tensile stretch, independently in each SHG family."""
    axes = material[:, None, :FAMILIES, :3]
    extension = np.linalg.norm(axes @ f.swapaxes(-1, -2), axis=-1) - 1.
    exposure = np.maximum(0., (extension - ONSET) / SCALE)**2
    after = material.copy()
    after[:, :FAMILIES, 3] *= np.exp(-rate * exposure.mean(axis=1))
    return after


def composition(material):
    weights = material[:, :FAMILIES, 3]
    mass = weights.sum(axis=1, keepdims=True)
    if np.any(mass <= 0):
        raise ValueError("No surviving collagen direction distribution")
    return mass, weights / mass


def branches(reference, damaged):
    """Factor local mass and normalized direction fractions in a 2 x 2 design."""
    original_mass, original_mix = composition(reference)
    mass, mix = composition(damaged)
    arms = {}
    for name, weight in (("control", mass * mix), ("quantity", original_mass * mix),
                         ("architecture", mass * original_mix), ("both", original_mass * original_mix)):
        arms[name] = damaged.copy()
        arms[name][:, :FAMILIES, 3] = weight
    return arms


def trajectory(mesh, reference, start, axis, percent, cycles):
    affine = stretch(axis, percent / 100.)
    base_mass, base_mix = composition(reference)
    material, guess = start, None
    path = []
    for completed in range(cycles + 1):
        # Each state is probed at the same peak, before the next release.
        # At zero added load F=I is stress-free for every family mixture.
        state, u, _ = equilibrium(mesh, material, axis, affine, guess)
        mass, mix = composition(material)
        state["mass"] = np.round((mass / base_mass).ravel(), 7).tolist()
        state["tv"] = np.round(.5 * np.abs(mix - base_mix).sum(axis=1), 7).tolist()
        path.append(state)
        if completed < cycles:
            material = release(material, mesh.gradients(affine, u))
            guess = u[mesh.free]
    return path, material


def experiment(mesh, reference, axis, percent):
    history, damaged = trajectory(mesh, reference, reference, axis, percent, PRE)
    paths = {}
    for name, material in branches(reference, damaged).items():
        path, _ = trajectory(mesh, reference, material, axis, percent, POST)
        paths[name] = path
        print("XY"[axis], percent, name, "mean mass", np.mean(path[0]["mass"]),
              "->", np.mean(path[-1]["mass"]), "max residual",
              max(r["residual"] for r in path), flush=True)
    return {"axis": "xy"[axis], "percent": percent, "history": history, "arms": paths}


def main():
    print("Extracting local families from the verified Ueda atlas", flush=True)
    material = image_material()
    material[:, FAMILIES:, 3] *= ELASTIC_WEIGHT
    mesh = Mesh()
    cases = [experiment(mesh, material, a, p) for p in (15, 25) for a in (0, 1)]
    data = {"atlas": SHA256, "shape": SHAPE, "size": SIZE.tolist(), "ratio": ELASTIC_WEIGHT,
            "before": PRE, "after": POST, "onset": ONSET, "scale": SCALE, "rate": RATE,
            "cases": cases}
    dest = ROOT.parent / "fatigue-data.js"
    with dest.open("w", encoding="ascii", newline="\n") as out:
        out.write("// Simulated fatigue on Ueda et al. Movie 1 (CC BY 4.0); sources/solve_fatigue.py\n")
        out.write("const FatigueData = ")
        json.dump(data, out, separators=(",", ":"), allow_nan=False)
        out.write(';\nif (typeof module !== "undefined") module.exports = FatigueData;\n')
    print(dest, dest.stat().st_size)


if __name__ == "__main__":
    main()
