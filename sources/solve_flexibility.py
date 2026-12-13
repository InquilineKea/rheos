"""Free-sided, gripped 3D dermis, reduced force paths and tangent modes.

Run python -m sources.solve_flexibility from the project root.
"""

import base64
import json
import os
from concurrent.futures import ProcessPoolExecutor
from itertools import product
import numpy as np
from scipy.sparse import diags
from scipy.sparse.linalg import eigsh

from sources.extract_relaxation import DT, SHA, fit, observations, response
from sources.solve_dermis import (
    PROTOTYPES, ROOT, SHA256, SHAPE, SIZE, Mesh, image_material, material_response,
)


N = len(PROTOTYPES)
FABRIC = ROOT / "flex-families.npz"
CALIBRATION = ROOT / "flex-fit.json"
STEP = .025
KNOTS = np.arange(13) * STEP
PROBE = 4  # 10% gripped extension
MODES = 12


def recruitment(e, lo, width):
    """Mean energy, tension and recruited fraction for uniformly distributed slack."""
    a = np.maximum(e - lo, 0.)
    b = np.maximum(a - width, 0.)
    return (a**3-b**3)/(6*width), (a*a-b*b)/(2*width), (a-b)/width


def constituents(f, material):
    axes = material["axes"][:, None]
    current = axes @ f.swapaxes(-1, -2)
    length = np.linalg.norm(current, axis=-1)
    unit = current / length[..., None]
    e = length - 1.
    w, t, k = recruitment(e[..., :N], material["lo"][:, None], material["width"])
    # Distinct, unslacked restoring springs for the elastic-fiber proxy.
    elastic = e[..., N:]
    energy = np.concatenate((w, .5*elastic**2), axis=-1)
    tension = np.concatenate((t, elastic), axis=-1)
    modulus = np.concatenate((k, np.ones_like(elastic)), axis=-1)
    return energy, tension, modulus, unit, length


def response_3d(f, material, tangent=False):
    axes = material["axes"][:, None]
    weights = material["weights"][:, None]
    energy, p, jac, h = material_response(f, material["empty"], tangent)
    w, t, k, v, length = constituents(f, material)
    energy += np.sum(w * weights, axis=-1)
    p += v.swapaxes(-1, -2) @ ((t*weights)[..., None]*axes)

    # A frame-indifferent constraint penalizes relative distortion, not
    # pure dilation. It represents excess constraints, not counted bonds.
    links = material["links"][:, None]
    c = f.swapaxes(-1, -2) @ f
    dev = c - np.trace(c, axis1=-2, axis2=-1)[..., None, None] * np.eye(3) / 3
    energy += links * .25 * (dev*dev).sum(axis=(-2, -1))
    p += links[..., None, None] * (f @ dev)
    if tangent:
        eye = np.eye(3)
        geo = t / length
        normal = axes.swapaxes(-1, -2) @ ((weights*geo)[..., None]*axes)
        dh = np.einsum("ik,...jl->...ijkl", eye, normal)
        if links.any():
            link_h = np.einsum("ik,...jl->...ijkl", eye, dev)
            link_h += np.einsum("...il,...kj->...ijkl", f, f)
            link_h += np.einsum("...ik,jl->...ijkl", f @ f.swapaxes(-1, -2), eye)
            link_h -= (2./3.) * np.einsum("...ij,...kl->...ijkl", f, f)
            dh += links[..., None, None, None, None] * link_h
        dyad = (v[..., :, None]*axes[..., None, :]).reshape(*length.shape, 9)
        h += dh.reshape(h.shape) + dyad.swapaxes(-1, -2) @ ((weights*(k-geo))[..., None]*dyad)
    return energy, p, jac, h


class Gripped(Mesh):
    response = staticmethod(response_3d)

    def __init__(self, axis, shape=SHAPE, size=SIZE):
        super().__init__(shape, size, grip_axis=axis)
        self.axis = axis
        self.shape = shape
        self.size = size
        self.count = np.bincount(self.ids.ravel(), minlength=self.dofs)

    def affine(self, strain):
        f = np.eye(3)
        f[self.axis, self.axis] += strain
        return f

    def extension(self, material, strain, guess=None):
        affine = self.affine(strain)
        u, energy, p, jac, residual, _ = self.solve(affine, material, guess)
        f = self.gradients(affine, u)
        axial = p[..., self.axis, self.axis].mean()
        if jac.min() <= 0 or abs(f[..., self.axis, self.axis].mean()-1-strain) > 1.e-9:
            raise ValueError("Invalid gripped solution")
        return f, u, axial, energy.mean(), residual


def tissue(fabric, params, damage=None, mask=0, elastin=1.):
    collagen, recoil, onset, width = params
    mass = fabric[:, :, 3].copy()
    intact = np.ones_like(mass[:, :N])
    lo = np.full_like(intact, onset)
    links = np.zeros(len(mass))
    if damage is not None:
        if mask & 1:
            intact = np.exp(-.75*damage)
        if mask & 2:
            lo += .075*(1-np.exp(-1.75*damage))
        if mask & 4:
            links = 1.2*(1-np.exp(-damage.mean(axis=1)))
    weights = mass.copy()
    weights[:, :N] *= collagen*intact
    weights[:, N:] *= recoil*elastin
    return dict(axes=fabric[:, :, :3], mass=mass, intact=intact, weights=weights,
                lo=lo, width=width, links=links, empty=fabric[:, :0])


def fabric_data():
    if not FABRIC.exists():
        np.savez_compressed(FABRIC, atlas=SHA256, families=image_material())
    with np.load(FABRIC) as cache:
        if str(cache["atlas"]) != SHA256:
            raise ValueError("Mismatched microscopy cache")
        return cache["families"]


def candidate(args):
    params, axis = args
    material = tissue(fabric_data(), params)
    mesh = Gripped(axis)
    values = [0.]
    guess = None
    for e in KNOTS[1:9]:
        _, u, reaction, _, _ = mesh.extension(material, e, guess)
        values.append(reaction)
        guess = u[mesh.free]*(e+STEP)/e
    return values


def calibrate(pool):
    time, train, test = observations()
    choices = [(k, elastin, lo, .10) for k, elastin, lo in
               product((24., 90., 240.), (1., 5.), (.01, .06))]
    curves = list(pool.map(candidate, product(choices, (0, 1))))
    scores = []
    for i, params in enumerate(choices):
        axial = np.mean(curves[2*i:2*i+2], axis=0)
        backbone = np.interp(time/20., KNOTS[:9], axial)
        score, prony = fit(time, train, backbone)
        scores.append((score, params, prony, backbone))
    scores.sort(key=lambda s: s[0])
    score, params, prony, backbone = scores[0]
    prediction = response(backbone, prony)
    print("Best solution:", params, prony, score, flush=True)
    sample = np.r_[np.arange(0, 101, 2), np.arange(101, 151, 2), np.arange(150, len(time), 10)]
    metrics = {
        "source": SHA, "dt": DT, "params": params, "prony": prony,
        "search": [[s, *p] for s, p, _, _ in scores],
        "time": time[sample].round(4).tolist(),
        "prediction": prediction[sample].round(6).tolist(),
        "train": train.mean(axis=0)[sample].round(6).tolist(),
        "test": test.mean(axis=0)[sample].round(6).tolist(),
        "testErrors": np.abs(test-prediction).mean(axis=1).tolist(),
        "nullErrors": np.abs(test-train.mean(axis=0)).mean(axis=1).tolist(),
    }
    CALIBRATION.write_text(json.dumps(metrics), encoding="ascii")
    return metrics


def condition(args):
    """Keep every SHG family amount, change its continuity, slack and restraint."""
    params, axis = args
    fabric = fabric_data()
    mesh = Gripped(axis)
    damage = np.zeros((len(fabric), N))
    guess = None
    history = []
    for cycle in range(21):
        material = tissue(fabric, params, damage, 7)
        f, u, force, _, residual = mesh.extension(material, .20, guess)
        guess = u[mesh.free]
        history.append([force, float(material["links"].mean()), residual])
        if cycle < 20:
            lengths = np.linalg.norm(fabric[:, None, :N, :3] @ f.swapaxes(-1, -2), axis=-1)
            damage += 2. * np.mean(np.maximum(lengths-1.03, 0.)**2, axis=1)
    return damage, history


def pack(array):
    return base64.b64encode(array.tobytes()).decode("ascii")


def modes(mesh, material, u):
    """Small perturbations at a fixed 10% displacement, not vibration rates."""
    k = mesh.evaluate(mesh.affine(KNOTS[PROBE]), u, material, True)[-1]
    # K and diagonal lumped geometric mass both omit the common cell volume / 8.
    mass = diags(mesh.count[mesh.free].astype(float))
    lam, vec = eigsh(k, k=MODES, M=mass, sigma=0., which="LM", tol=1.e-10,
                     v0=np.random.default_rng(43).normal(size=k.shape[0]))
    err = np.linalg.norm(k @ vec - (mass @ vec)*lam, axis=0)/np.linalg.norm(k @ vec, axis=0)
    if lam.min() <= 0 or err.max() > 1.e-6:
        raise ValueError("Nonpositive or unresolved tangent mode")
    full = np.zeros((MODES, mesh.dofs))
    full[:, mesh.free] = vec.T
    scale = np.linalg.norm(full.reshape(MODES, -1, 3), axis=2).max(axis=1)
    return {"values": (lam*mesh.size[mesh.axis]**2).tolist(), "error": float(err.max()),
            "vectors": pack(np.rint(127 * full / scale[:, None]).astype("i1"))}


def branch(args):
    params, axis, mask, elastic, damage = args
    mesh = Gripped(axis)
    material = tissue(fabric_data(), params, damage, mask, elastic)
    mass = material["mass"][:, :N]
    active = mass * material["intact"]
    summary = {
        "axis": "xy"[axis], "mask": mask, "elastic": elastic,
        "mass": float(mass.sum(axis=1).mean()), "connected": float(active.sum(axis=1).mean()),
        "slip": float(((material["lo"]-params[2])*mass).sum(axis=1).mean()),
        "restraint": float(material["links"].mean()), "rows": [],
    }
    guess = None
    last = 0.
    for i, e in enumerate(KNOTS[1:], 1):
        f, u, force, energy, residual = mesh.extension(material, e, guess)
        guess = u[mesh.free]*(e+STEP)/e
        if force <= last or np.abs(u).max() >= 327.67:
            raise ValueError("Invalid reduced path")
        last = force
        if i == PROBE:
            summary["modes"] = modes(mesh, material, u)
        _, tension, k, v, _ = constituents(f, material)
        stress = tension * material["weights"][:, None] * v[..., axis] * material["axes"][:, None, :, axis]
        recruited = (active[:, None]*k[..., :N]).sum(axis=-1).mean()/summary["connected"]
        local = f[..., axis, axis].mean(axis=1)-1.
        summary["rows"].append({
            "force": float(force), "energy": float(energy), "recruited": float(recruited),
            "collagen": float(stress[..., :N].sum(axis=-1).mean()),
            "recoil": float(stress[..., N:].sum(axis=-1).mean()),
            "residual": float(residual), "minJ": float(np.linalg.det(f).min()),
            "peak": float(local.max()), "u": pack(np.rint(100*u).astype("<i2")),
        })
    return summary


def generate(pool, calibration):
    params = calibration["params"]
    conditions = list(pool.map(condition, [(params, axis) for axis in range(2)]))
    jobs = [(params, axis, mask, elastic, conditions[axis][0])
            for axis, mask, elastic in product(range(2), range(8), (1., 0.))]
    cases = []
    for r in pool.map(branch, jobs):
        print("Solved", r["axis"], r["mask"], r["elastic"], "P20", r["rows"][7]["force"],
              "first mode", r["modes"]["values"][0], flush=True)
        cases.append(r)
    result = {"atlas": SHA256, "shape": SHAPE, "size": SIZE.tolist(), "step": STEP,
              "probe": PROBE, "fit": calibration, "history": [item[1] for item in conditions],
              "cases": cases}
    out = ROOT.parent / "flex-data.js"
    with out.open("w", encoding="ascii", newline="\n") as stream:
        stream.write("// Simulated fields, Ueda et al. and Ammam et al. (CC BY 4.0); sources/solve_flexibility.py\n")
        stream.write("const FlexData = ")
        json.dump(result, stream, separators=(",", ":"), allow_nan=False)
        stream.write(';\nif (typeof module !== "undefined") module.exports = FlexData;\n')
    print(out, out.stat().st_size)


def main():
    fabric_data()
    with ProcessPoolExecutor(max_workers=min(5, os.cpu_count() or 1)) as pool:
        generate(pool, calibrate(pool))


if __name__ == "__main__":
    main()
