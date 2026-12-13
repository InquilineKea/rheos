"""Run from the project root with python -m unittest discover -s tests."""

import unittest

import numpy as np

from sources.extract_texture import SIDE, SLAB, SPACING, directions, paired


class TextureTests(unittest.TestCase):
    def test_recover_axis_of_extruded_texture(self):
        pixels = np.indices((SLAB + 20, SIDE, SIDE), dtype=np.float32)
        for axis in range(3):
            image = sum(np.sin(pixels[i] * SPACING[i] / 3)
                        for i in range(3) if i != 2 - axis)
            tangent, weight = directions(image, np.ones((SIDE, SIDE), bool), 0)
            self.assertTrue(np.all(weight > 0))
            np.testing.assert_allclose(np.abs(tangent[..., axis]), 1, atol=1e-5)

    def test_independent_matches_exhaustive_pairs_without_polarity(self):
        a = np.array([[0., -1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]])
        b = a[[2, 0, 1, 3]]
        weight = np.array([1., 2., .4, 3.])
        result = paired(a, b, weight)
        total = sum((u @ v)**2 * weight[i] * weight[j]
                    for i, u in enumerate(a) for j, v in enumerate(b))
        self.assertAlmostEqual(result["independent"], total / weight.sum()**2)
        self.assertAlmostEqual(result["same"], 5 / weight.sum())
        a[1:3] *= -1
        self.assertEqual(result, paired(a, b, weight))


if __name__ == "__main__":
    unittest.main()
