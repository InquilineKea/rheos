"""Finite-strain equilibrium of the Ueda display atlas, not a fitted material.

From the project root: python -m sources.solve_dermis
"""

import json
from itertools import product

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

from sources.extract_texture import COUNT, GRID, ROOT, SHA256, SLAB, read_atlas, regions


SIZE = np.array([633., 633., 2. * (COUNT - 1)])
SHAPE = (GRID, GRID, COUNT // SLAB)
RATIOS = (0., .25, .5)  # Relative TPAF reinforcement, a sensitivity assumption.
PROTOTYPES = np.array([a for a in product((-1, 0, 1), repeat=3)
                       if a > (0, 0, 0)], dtype=float)
PROTOTYPES /= np.linalg.norm(PROTOTYPES, axis=1)[:, None]


def families(tangents, weights):
    """Compress a field of unoriented lines without treating brightness as mass."""
    v = tangents.reshape(-1, 3).astype(float)
    w = weights.ravel()
    scores = v @ PROTOTYPES.T
    bins = np.argmax(np.abs(scores), axis=1)
    signed = w * np.sign(scores[np.arange(len(w)), bins])
    n = len(PROTOTYPES)
    mass = np.bincount(bins, w, minlength=n)
    axes = np.stack([np.bincount(bins, signed * u, minlength=n) for u in v.T], axis=1)
    axes[mass == 0] = PROTOTYPES[mass == 0]
    axes /= np.linalg.norm(axes, axis=1)[:, None]
    return np.column_stack((axes, mass / mass.sum()))


def image_material():
    cells = []
    for a, wa, b, wb in regions(read_atlas()):
        cells.append(np.vstack((families(a, wa), families(b, wb))))
    return np.array(cells)


def material_response(f, material, tangent=False):
    """Energy, first Piola stress and consistent tangent at each Gauss point.

    Axes: element, quadrature point, spatial component, reference component.
    Same normalized neo-Hookean and tension-only law as tensor.js.
    """
    jac = np.linalg.det(f)
    if np.any(jac <= 0):
        raise ValueError("Inverted element")
    log = np.log(jac)
    inv_t = np.linalg.inv(f).swapaxes(-1, -2)
    coeff = 10 * log - 1
    energy = .5 * ((f * f).sum(axis=(-2, -1)) - 3) - log + 5 * log**2
    p = f + coeff[..., None, None] * inv_t
    axes, w = material[:, None, :, :3], material[:, None, :, 3]
    current = axes @ f.swapaxes(-1, -2)
    extension = np.maximum((current * current).sum(axis=-1) - 1, 0.)
    extension[extension <= 1.e-12] = 0.
    energy += 1.5 * (w * extension**2).sum(axis=-1)
    tension = 6 * w * extension
    p += current.swapaxes(-1, -2) @ (tension[..., None] * axes)
    if not tangent:
        return energy, p, jac, None
    eye = np.eye(3)
    k = eye + axes.swapaxes(-1, -2) @ (tension[..., None] * axes)
    h = np.einsum("ik,...jl->...ijkl", eye, k)
    h += 10 * np.einsum("...ij,...kl->...ijkl", inv_t, inv_t)
    h -= np.einsum("...il,...kj->...ijkl", inv_t * coeff[..., None, None], inv_t)
    h = h.reshape(*jac.shape, 9, 9)
    dyads = (current[..., :, None] * axes[..., None, :]).reshape(*extension.shape, 9)
    active = 12 * w * (extension > 0)
    h += dyads.swapaxes(-1, -2) @ (active[..., None] * dyads)
    return energy, p, jac, h


class Mesh:
    """Conforming trilinear hexahedra, full 2 x 2 x 2 Gauss integration."""

    def __init__(self, shape=SHAPE, size=SIZE, grip_axis=None):
        nx, ny, nz = shape
        spacing = np.array(size) / shape
        nodes = np.arange((nx + 1) * (ny + 1) * (nz + 1)).reshape(nz + 1, ny + 1, nx + 1)
        self.interior = nodes[1:-1, 1:-1, 1:-1].ravel()
        if grip_axis is not None:
            # Rigid end grips translate axially. All remaining surface nodes
            # are unknowns with natural (traction-free) boundary conditions.
            self.interior = np.moveaxis(nodes, 2-grip_axis, 0)[1:-1].ravel()
        self.dofs = 3 * nodes.size
        self.free = (3 * self.interior[:, None] + np.arange(3)).ravel()
        offsets = np.array(list(product(range(2), repeat=3)))
        elements = np.stack([nodes[z:z+nz, y:y+ny, x:x+nx].ravel()
                             for x, y, z in offsets], axis=1)
        self.ids = (3 * elements[:, :, None] + np.arange(3)).reshape(-1, 24)
        signs = 2 * offsets - 1
        points = signs / np.sqrt(3.)
        shape_values = (1 + points[:, None, :] * signs) / 2
        gradients = shape_values.prod(axis=-1, keepdims=True) / shape_values * signs / spacing
        self.b = np.einsum("qaj,ik->qijak", gradients, np.eye(3)).reshape(8, 9, 24)
        # Only interior fluctuations are unknown. The same corner DOFs are
        # shared by every adjacent element, including across depth bands.
        reduced = np.full(self.dofs, -1)
        reduced[self.free] = np.arange(len(self.free))
        ids = reduced[self.ids]
        rows, cols = np.broadcast_arrays(ids[:, :, None], ids[:, None, :])
        self.keep = (rows >= 0) & (cols >= 0)
        self.indices = rows[self.keep], cols[self.keep]

    def gradients(self, affine, offsets):
        u = offsets[self.ids]
        return affine + (u @ self.b.reshape(-1, 24).T).reshape(-1, 8, 3, 3)

    response = staticmethod(material_response)

    def evaluate(self, affine, offsets, material, tangent=False):
        f = self.gradients(affine, offsets)
        energy, p, jac, h = self.response(f, material, tangent)
        # Common cell volume / 8 cancels from equilibrium and residual ratios.
        local = p.reshape(-1, 72) @ self.b.reshape(-1, 24)
        force = np.bincount(self.ids.ravel(), local.ravel(), minlength=self.dofs)
        stiffness = None
        if tangent:
            blocks = (self.b.transpose(0, 2, 1) @ (h @ self.b)).sum(axis=1)
            stiffness = coo_matrix((blocks[self.keep], self.indices),
                                   shape=(len(self.free),) * 2).tocsc()
        return energy, p, jac, force, stiffness

    def solve(self, affine, material, initial=None):
        u = np.zeros(self.dofs)
        if initial is not None:
            u[self.free] = initial
        for iteration in range(24):
            energy, p, jac, force, stiffness = self.evaluate(affine, u, material, True)
            residual = force[self.free]
            relative = np.linalg.norm(residual) / max(np.linalg.norm(force), 1.e-12)
            if relative < 1.e-8:
                return u, energy, p, jac, relative, iteration
            step = spsolve(stiffness, -residual)
            slope = residual @ step
            if not np.isfinite(slope) or slope >= 0:
                raise ValueError("No descent direction")
            for scale in .5 ** np.arange(16):
                trial = u.copy()
                trial[self.free] += scale * step
                try:
                    trial_energy = self.evaluate(affine, trial, material)[0]
                except ValueError:
                    continue
                if trial_energy.sum() <= energy.sum() + 1.e-4 * scale * slope + 1.e-12:
                    u = trial
                    break
            else:
                raise ValueError("Line search failed")
        raise ValueError(f"Equilibrium not reached: {relative}")


def stretch(axis, strain):
    scales = np.full(3, (1. + strain)**-.5)
    scales[axis] = 1. + strain
    return np.diag(scales)


def equilibrium(mesh, material, axis, affine, initial):
    uniform = material_response(np.broadcast_to(affine, (len(material), 1, 3, 3)), material)[0].mean()
    u, energy, p, jac, residual, iterations = mesh.solve(affine, material, initial)
    if abs(jac.mean() - 1.) > 1.e-9 or energy.mean() > uniform + 1.e-10:
        raise ValueError("Inconsistent volume or energy")
    state = {
        "u": np.round(u[mesh.free], 7).tolist(),
        "stress": np.round(p[..., axis, axis].mean(axis=1), 8).tolist(),
        "energy": np.round(energy.mean(axis=1), 10).tolist(),
        "uniformEnergy": float(uniform),
        "minJ": float(jac.min()), "maxJ": float(jac.max()),
        "residual": float(residual),
    }
    return state, u, iterations


def run_path(mesh, material, axis):
    path = []
    prev = np.zeros(len(mesh.free))
    step = prev.copy()
    for percent in range(1, 31):
        affine = stretch(axis, percent / 100.)
        state, u, iterations = equilibrium(mesh, material, axis, affine, prev + step)
        step, prev = u[mesh.free] - prev, u[mesh.free]
        path.append(state)
        if percent % 5 == 0:
            print("XY"[axis], percent, "iterations", iterations, "residual", state["residual"],
                  "J", state["minJ"], state["maxJ"], "energy", np.mean(state["energy"]),
                  "affine", state["uniformEnergy"], flush=True)
    return path


def main():
    mesh = Mesh()
    print("Reading local SHG and TPAF directions...", flush=True)
    fabric = image_material()
    data = {"atlas": SHA256, "shape": SHAPE, "size": SIZE.tolist(), "cases": []}
    for ratio in RATIOS:
        print("TPAF ratio", ratio, flush=True)
        material = fabric.copy()
        material[:, len(PROTOTYPES):, 3] *= ratio
        case = {"tpafRatio": ratio}
        for axis, label in enumerate("xy"):
            case[label] = run_path(mesh, material, axis)
        data["cases"].append(case)
    dest = ROOT.parent / "mechanics-data.js"
    with dest.open("w", encoding="ascii", newline="\n") as out:
        out.write("// Model from Ueda et al. Movie 1 (CC BY 4.0); sources/solve_dermis.py\n")
        out.write("const MechanicsData = ")
        json.dump(data, out, separators=(",", ":"), allow_nan=False)
        out.write(';\nif (typeof module !== "undefined") module.exports = MechanicsData;\n')
    print(dest, dest.stat().st_size)


if __name__ == "__main__":
    main()
