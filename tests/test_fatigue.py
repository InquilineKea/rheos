"""Numerical controls for fatigue, zero-load release and matched interventions."""

import unittest

import numpy as np

from sources.solve_dermis import Mesh, PROTOTYPES, stretch
from sources.solve_fatigue import FAMILIES, branches, composition, release, trajectory


class FatigueTests(unittest.TestCase):
    def setUp(self):
        self.mesh = Mesh((2, 2, 2), np.ones(3))
        self.fabric = np.zeros((8, 2 * FAMILIES, 4))
        self.fabric[:, :, :3] = np.tile(PROTOTYPES, (2, 1))
        self.fabric[:, :FAMILIES, 3] = 1. / FAMILIES
        self.fabric[:, FAMILIES:, 3] = .25 / FAMILIES

    def test_release_is_local_tension_only_and_does_not_damage_tpaf(self):
        f = np.tile(np.eye(3), (8, 8, 1, 1))
        f[0] = stretch(0, .25)
        damaged = release(self.fabric, f)
        np.testing.assert_array_equal(release(self.fabric, f, rate=0), self.fabric)
        np.testing.assert_array_equal(self.fabric[1:], damaged[1:])
        np.testing.assert_array_equal(self.fabric[:, FAMILIES:], damaged[:, FAMILIES:])
        self.assertTrue(np.all(damaged[0, :FAMILIES, 3] <= self.fabric[0, :FAMILIES, 3]))
        self.assertAlmostEqual(composition(damaged)[0][1, 0], 1.)
        self.assertLess(composition(damaged)[0][0, 0], 1.)
        compressed = PROTOTYPES[:, 0] == 0.
        np.testing.assert_array_equal(self.fabric[0, :FAMILIES][compressed],
                                      damaged[0, :FAMILIES][compressed])

    def test_two_by_two_repair_holds_the_other_factor_fixed_in_every_element(self):
        f = np.tile(stretch(1, .25), (8, 8, 1, 1))
        damaged = release(self.fabric, f)
        a = branches(self.fabric, damaged)
        np.testing.assert_allclose(a["control"], damaged)
        np.testing.assert_allclose(a["both"], self.fabric)
        m, q = composition(damaged)
        initial_mass, initial_mix = composition(self.fabric)
        np.testing.assert_allclose(composition(a["architecture"])[0], m)
        np.testing.assert_allclose(composition(a["architecture"])[1], initial_mix)
        np.testing.assert_allclose(composition(a["quantity"])[0], initial_mass)
        np.testing.assert_allclose(composition(a["quantity"])[1], q)
        self.assertFalse(np.allclose(m, initial_mass))
        self.assertFalse(np.allclose(q, initial_mix))
        for arm in a.values():
            u, energy, stress, _, _, _ = self.mesh.solve(np.eye(3), arm)
            np.testing.assert_allclose(u, 0.)
            np.testing.assert_allclose(energy, 0.)
            np.testing.assert_allclose(stress, 0.)

    def test_completed_cycles_do_not_count_the_diagnostic_probe(self):
        _, once = trajectory(self.mesh, self.fabric, self.fabric, 0, 15, 1)
        path, twice = trajectory(self.mesh, self.fabric, once, 0, 15, 1)
        full, last = trajectory(self.mesh, self.fabric, self.fabric, 0, 15, 2)
        np.testing.assert_allclose(twice, last)
        self.assertEqual(path[0]["mass"], full[1]["mass"])
        self.assertTrue(np.all(np.diff([r["mass"] for r in full], axis=0) < 0.))
        self.assertTrue(np.all(np.diff([r["stress"] for r in full], axis=0) < 0.))


if __name__ == "__main__":
    unittest.main()
