"""Checks for the gripped FE problem; no network or raw data needed."""

import unittest

import numpy as np

from sources.solve_dermis import PROTOTYPES
from sources.solve_flexibility import Gripped, N, modes, recruitment, response_3d, tissue


class GrippedTests(unittest.TestCase):
    def setUp(self):
        self.mesh = Gripped(1, (3, 3, 4), np.array([3., 3., 2.]))
        self.fabric = np.zeros((36, 2*N, 4))
        self.fabric[:, :, :3] = np.tile(PROTOTYPES, (2, 1))
        rng = np.random.default_rng(41)
        w = rng.uniform(.2, 1., (36, 2, N))
        self.fabric[:, :, 3] = (w / w.sum(axis=-1, keepdims=True)).reshape(36, -1)
        self.params = (90., 5., .06, .1)
        self.damage = rng.uniform(0., 1., (36, N))
        self.mat = tissue(self.fabric, self.params, self.damage, 7)

    def test_free_sides_contract_and_the_grip_reaction_is_the_energy_derivative(self):
        mesh = self.mesh
        f, u, reaction, _, residual = mesh.extension(self.mat, .15)
        self.assertLess(residual, 1.e-8)
        self.assertLess(f[..., 0, 0].mean(), 1.)
        self.assertAlmostEqual(f[..., 1, 1].mean(), 1.15)
        force = mesh.evaluate(mesh.affine(.15), u, self.mat)[3]
        np.testing.assert_allclose(force[mesh.free], 0., atol=1.e-7)
        end_force = force.reshape(5, 4, 4, 3)[:, -1, :, 1].sum()
        self.assertAlmostEqual(end_force * 3 / (36 * 8), reaction, places=7)
        h = 1.e-5
        energy = [mesh.extension(self.mat, .15 + sign*h, u[mesh.free])[3] for sign in (1, -1)]
        self.assertAlmostEqual((energy[0] - energy[1]) / (2*h), reaction, places=5)

    def test_frame_indifference_and_tangent_with_all_constraints(self):
        rng = np.random.default_rng(2)
        f = self.mesh.affine(.17) + rng.normal(size=(36, 1, 3, 3))*.03
        rotation = np.array([[0., -1., 0.], [1., 0., 0.], [0., 0., 1.]])
        energy, p, _, tangent = response_3d(f, self.mat, True)
        rotated = response_3d(rotation @ f, self.mat)
        np.testing.assert_allclose(rotated[0], energy, atol=1.e-10)
        np.testing.assert_allclose(rotated[1], rotation @ p, atol=1.e-10)
        d = rng.normal(size=f.shape)
        h = 1.e-6
        a, b = [response_3d(f+sign*h*d, self.mat) for sign in (1, -1)]
        predicted = (tangent @ d.reshape(36, 1, 9, 1)).reshape(f.shape)
        np.testing.assert_allclose(predicted, (a[1]-b[1])/(2*h), atol=1.e-6)

    def test_recruitment_sliding_and_fragmentation_do_not_consume_mass(self):
        w, t, k = recruitment(np.array([0., .11, .30]), .06, .10)
        np.testing.assert_allclose(k, [0., .5, 1.])
        np.testing.assert_allclose(t, [0., .0125, .19])
        self.assertEqual(w[0], 0.)
        for mask in range(8):
            m = tissue(self.fabric, self.params, self.damage, mask)
            np.testing.assert_array_equal(m["mass"], self.fabric[:, :, 3])
            self.assertEqual(np.all(m["intact"] < 1.), bool(mask & 1))
            self.assertEqual(np.all(m["lo"] > .06), bool(mask & 2))
            self.assertEqual(np.all(m["links"] > 0.), bool(mask & 4))

    def test_small_perturbations_are_resolved_positive_modes(self):
        _, u, _, _, _ = self.mesh.extension(self.mat, .10)
        spectrum = modes(self.mesh, self.mat, u)
        self.assertGreater(min(spectrum["values"]), 0.)
        self.assertLess(spectrum["error"], 1.e-6)


if __name__ == "__main__":
    unittest.main()
