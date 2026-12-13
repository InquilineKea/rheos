"""Build the small, offline spatial inputs used in the matrix experiment.

Restrepo et al., doi:10.6019/S-BIAD2376, D004_SKIN_NS_S03_R01 (Table S1).
Ueda et al., doi:10.1038/s41598-019-47213-5, movie atlas from extract_volume.py.
Both CC BY 4.0. The coordinate frames describe different people.
"""

import hashlib
import json
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image
from scipy.ndimage import gaussian_filter


ROOT = Path(__file__).resolve().parent
BASE = ("https://ftp.ebi.ac.uk/biostudies/fire/S-BIAD/376/S-BIAD2376/Files/nsatlas/"
        "merfish/202304121534_MSSM-Ji-Skin3-VA227_VMSC02701/region_0/")
HASHES = {
    "baysor_cell_metadata.csv": "9ecb4d654983d7f942e983c8eab05d0242c5b0bf12f74d9bde1d5b600de7fbbc",
    "baysor_cell_by_gene.csv": "a0521d7134f6dc7df7cb8792db12f2c85a6a8e7441d06fdeb04e98607aefa6b1",
}
GENES = ["COL1A1", "COL6A1", "COL12A1", "MMP1", "MMP2", "TGFBR2", "POSTN",
         "PDGFRA", "SFRP2", "CCDC80", "C1R"]
GRID = 12


def source(name):
    path = ROOT / name
    if not path.exists():
        with urllib.request.urlopen(BASE + name, timeout=180) as response:
            data = response.read(140_000_000)
        if hashlib.sha256(data).hexdigest() != HASHES[name]:
            raise ValueError("Unexpected archive response: " + name)
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest() != HASHES[name]:
        raise ValueError("Check input against S-BIAD2376: " + name)
    return path


def fields():
    cells = pd.read_csv(source("baysor_cell_metadata.csv"), index_col="EntityID")
    counts = pd.read_csv(source("baysor_cell_by_gene.csv"), index_col="cell",
                         usecols=["cell"] + GENES)
    if (not cells.index.is_unique or not counts.index.is_unique or len(cells) != 132207
            or not cells.index.sort_values().equals(counts.index.sort_values())):
        raise ValueError("Unmatched segmentation and expression IDs")
    data = cells.join(counts)
    data = data[data.transcript_count >= 20]
    result = []
    for x in (633, 1266, 1899):
        y = 4431
        window = data[(data.center_x // 633 == x // 633) & (data.center_y // 633 == 7)]
        rows = []
        for cell in window.itertuples():
            # These IDs exceed JS safe integer precision. Never cast them to a float.
            rows.append([str(cell.Index), round(cell.center_x - x, 3),
                         round(cell.center_y - y, 3), cell.transcript_count,
                         *[getattr(cell, gene) for gene in GENES]])
        result.append({"origin": [x, y], "rows": rows})
    return result


def slabs():
    # Estimate 3D texture directions on the movie lattice, not fiber centerlines.
    path = ROOT / "dermis-atlas.jpg"
    atlas = np.asarray(Image.open(path))
    tiles = atlas.reshape(12, 224, 16, 224, 3).transpose(0, 2, 1, 3, 4)
    cyan = tiles.reshape(192, 224, 224, 3)[..., 1:].mean(axis=3, dtype=np.float32)
    spacing = np.array([2., 633 / 224, 633 / 224])
    index = np.arange(224)
    valid = (abs(index - 224 / 3) > 3) & (abs(index - 448 / 3) > 3)
    mask = valid[:, None] & valid[None, :]
    bins = index * GRID // 224
    labels = (bins[:, None] * GRID + bins[None, :]).ravel()
    for start in range(0, 192, 24):
        # Pad the filters on both sides so slab boundaries do not introduce edges.
        lo = max(0, start - 16)
        image = cyan[lo:start + 40]
        gradients = np.gradient(gaussian_filter(image, 2.5 / spacing), *spacing)
        tensor = np.empty((6, 224, 224, 3, 3), dtype=np.float32)
        offset = start - lo + 2
        for i in range(3):
            for j in range(i, 3):
                field = gaussian_filter(gradients[i] * gradients[j] * mask, 6 / spacing)
                tensor[..., i, j] = tensor[..., j, i] = field[offset:offset + 24:4]
        values, vectors = np.linalg.eigh(tensor)
        confidence = (values[..., 1] - values[..., 0]) * mask
        denominator = np.bincount(labels, confidence.sum(axis=0).ravel())
        if np.any(denominator <= 0):
            raise ValueError("Insufficient directional texture")
        slab = {"section": start + 12}
        for axis, i in (("x", 2), ("y", 1)):
            projected = (vectors[..., i, 0] ** 4 * confidence).sum(axis=0)
            moment = np.bincount(labels, projected.ravel()) / denominator
            slab[axis] = np.round(moment, 5).tolist()
        # Axes have no polarity: average dyads, never signed tangent vectors.
        dyads = np.empty((GRID ** 2, 3, 3))
        tangent = vectors[..., ::-1, 0]  # image XYZ rather than array ZYX
        for i in range(3):
            for j in range(i, 3):
                component = (tangent[..., i] * tangent[..., j] * confidence).sum(axis=0)
                dyads[:, i, j] = dyads[:, j, i] = np.bincount(labels, component.ravel()) / denominator
        _, axes = np.linalg.eigh(dyads)
        slab["axes"] = np.round(axes[:, :, -1], 5).tolist()
        yield slab


def main():
    data = {"base": BASE, "hashes": HASHES, "genes": GENES, "grid": GRID,
            "fields": fields(), "slabs": list(slabs())}
    path = ROOT.parent / "matrix-data.js"
    with path.open("w", encoding="ascii", newline="\n") as out:
        out.write("// Generated by sources/extract_matrix.py. See README for attribution.\n")
        out.write("const MatrixData = ")
        json.dump(data, out, separators=(",", ":"), allow_nan=False)
        out.write(';\nif (typeof module !== "undefined") module.exports = MatrixData;\n')
    print(path, path.stat().st_size, [len(field["rows"]) for field in data["fields"]])


if __name__ == "__main__":
    main()
