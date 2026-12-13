"""Independent small problems for the production hyperelastic solver."""

import unittest

import numpy as np

from sources.solve_dermis import Mesh, families, material_response, stretch


class MechanicsTests(unittest.TestCase):
    def setUp(self):
        self.mesh = Mesh((3, 3, 4), np.array([3., 3., 2.]))
        rng = np.random.default_rng(4)
        self.mat = rng.normal(size=(36, 8, 4))
        self.mat[:, :, :3] /= np.linalg.norm(self.mat[:, :, :3], axis=2, keepdims=True)
        self.mat[:, :, 3] = 1.25 / 8
        self.f = stretch(0, .15)

    def test_polarity_and_brightness_do_not_change_families(self):
        v = self.mat[0, :, :3].copy()
        w = np.arange(1, len(v) + 1)
        a = families(v, w)
        v[::2] *= -1
        np.testing.assert_allclose(families(v, w * 12), a)
        self.assertAlmostEqual(a[:, 3].sum(), 1.)

    def test_zero_load_and_constant_fabric_recover_affine_motion(self):
        for f, mat in [(np.eye(3), self.mat), (self.f, np.repeat(self.mat[:1], 36, axis=0))]:
            u, _, _, jac, residual, _ = self.mesh.solve(f, mat)
            self.assertLess(residual, 1.e-8)
            np.testing.assert_allclose(u, 0., atol=1.e-10)
            np.testing.assert_allclose(jac, 1.)

    def test_nodal_forces_and_tangent_differentiate_energy(self):
        rng = np.random.default_rng(7)
        u = np.zeros(self.mesh.dofs)
        u[self.mesh.free] = rng.normal(size=len(self.mesh.free)) * .007
        direction = np.zeros_like(u)
        direction[self.mesh.free] = rng.normal(size=len(self.mesh.free))
        _, _, _, force, stiffness = self.mesh.evaluate(self.f, u, self.mat, True)
        h = 1.e-7
        a, b = [self.mesh.evaluate(self.f, u + h * sign * direction, self.mat)
                for sign in (1, -1)]
        self.assertAlmostEqual(force @ direction, (a[0].sum() - b[0].sum()) / (2*h), places=6)
        derivative = (a[3] - b[3]) / (2*h)
        np.testing.assert_allclose(stiffness @ direction[self.mesh.free],
                                   derivative[self.mesh.free], rtol=1.e-6, atol=1.e-6)

    def test_connected_equilibrium_reduces_energy_and_preserves_total_volume(self):
        u, energy, _, jac, residual, _ = self.mesh.solve(self.f, self.mat)
        affine = self.mesh.evaluate(self.f, np.zeros_like(u), self.mat)
        self.assertLess(energy.mean(), affine[0].mean())
        self.assertGreater(np.std(jac), 1.e-5)
        self.assertAlmostEqual(jac.mean(), 1.)
        self.assertLess(residual, 1.e-8)
        force = self.mesh.evaluate(self.f, u, self.mat)[3]
        np.testing.assert_allclose(force.reshape(-1, 3).sum(axis=0), 0., atol=1.e-10)
        with self.assertRaises(ValueError):
            material_response(-np.eye(3)[None, None], self.mat[:1])


if __name__ == "__main__":
    unittest.main()
