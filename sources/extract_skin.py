"""Extract CC BY 4.0 Hamburg group summaries and Rupani cheek meshes.

Requires requests, numpy, scipy, openpyxl. Large source files stay local.
"""

import hashlib
import io
import json
import re
import struct
import xml.etree.ElementTree as ET
import zipfile
import zlib
from pathlib import Path

import numpy as np
import openpyxl
import requests
from scipy.io import loadmat
from scipy.spatial import cKDTree


ROOT = Path(__file__).resolve().parent
BASE = "https://zenodo.org/records/13939433/files/"
ARCHIVE = BASE + "Rupani_Skin_Stretch_Data.zip?download=1"
TABLES = [
    (11712028, 16773, ["CM"] + ["R%d" % i for i in range(10)]),
    (12374563, 70383, ["SEr", "SEsc", "SEsm", "SEw"]),
    (12374564, 70373, ["MI", "EI", "DSC"]),
]


def cached(name, url, signature):
    file = ROOT / name
    if not file.exists():
        response = requests.get(url, timeout=60)
        response.raise_for_status()
        if not response.content.startswith(signature):
            raise ValueError(name)
        file.write_bytes(response.content)
    return file


def reference():
    result = {}
    for pmc, suffix, keys in TABLES:
        name = f"JOCD-24-e{suffix}-s001.docx"
        url = f"https://pmc-oa-opendata.s3.amazonaws.com/PMC{pmc}.1/{name}"
        with zipfile.ZipFile(cached(name, url, b"PK")) as z:
            doc = ET.fromstring(z.read("word/document.xml"))
        ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
        rows = [["".join(t.text or "" for t in cell.iter(ns + "t"))
                 for cell in row.findall(ns + "tc")] for row in doc.iter(ns + "tr")]
        assert len(rows) == 2 + 6 * len(keys)
        assert rows[1][1:] == ["Forehead", "Cheek", "Neck", "D\xe9collet\xe9", "Hand"]
        for index, key in enumerate(keys):
            offset = 2 + 6 * index
            values = []
            for label, *sites in rows[offset + 1:offset + 6]:
                n = int(label.split("=")[-1]) if "=" in label else 60
                group = []
                for cell in sites:
                    text = cell.replace(",", ".").replace("Q1", "").replace("Q3", "")
                    stats = list(map(float, re.findall(r"\d+(?:\.\d+)?", text)))
                    assert len(stats) == (2 if suffix == 16773 else 5)
                    assert stats[1] >= 0 and stats[2:] == sorted(stats[2:])
                    group.append([n] + stats)
                assert len(group) == 5
                values.append(group)
            result[key] = {"doi": f"10.1111/jocd.{suffix}", "values": values}
    return result


def part(start, end):
    with requests.get(ARCHIVE, headers={"Range": f"bytes={start}-{end}"},
                      stream=True, timeout=120) as r:
        if r.status_code != 206 or r.headers.get("Content-Range") != f"bytes {start}-{end}/2920868561":
            raise ValueError("Unexpected archive range")
        return r.content


def relief(points, centers, minor_axis):
    """Illustrative wave template: align short waves with local compression."""
    # Phase and wavelength are not recorded in the source. Blend overlapping
    # cosine patches; axis sign is immaterial for a cosine centered on the patch.
    chosen = np.random.default_rng(21).permutation(len(centers))[::12]
    distance, index = cKDTree(centers[chosen]).query(points, k=18)
    patch = chosen[index]
    offset = points[:, None] - centers[patch]
    coordinate = (offset * minor_axis[patch]).sum(axis=2)
    weight = np.exp(-.5 * (distance / 4) ** 2)
    height = (np.cos(2 * np.pi * coordinate / 8) * weight).sum(axis=1)
    return np.tanh(height / np.sqrt((weight ** 2).sum(axis=1))).round(3).tolist()


def mesh(name, donor, entry):
    file = ROOT / (f"face-{name}.mat" if donor == "pp01" else f"face-{donor}-{name}.mat")
    if not file.exists():
        # ZipFile returns offsets relative to the downloaded central-directory tail.
        start = 2920803561 + entry.header_offset
        data = part(start, start + entry.compress_size + 511)
        pos = 30 + sum(struct.unpack_from("<HH", data, 26))
        raw = zlib.decompress(data[pos:pos + entry.compress_size], -15)
        assert zlib.crc32(raw) == entry.CRC
        file.write_bytes(raw)
    assert zlib.crc32(file.read_bytes()) == entry.CRC
    d = loadmat(file, simplify_cells=True)["DIC3DPPresults"]
    # pp0B smile and pout sort e.g. frame 12 before frame 2 in the
    # MAT array. Interpret the overview's trial 5 in numeric capture order.
    paths = d["DIC2Dinfo"]["ImPaths"][:len(d["Points3D_ARBM"])]
    frames = [int(re.search(r"_face_(\d+)_", str(p)).group(1)) for p in paths]
    order = np.argsort(frames)
    assert order[0] == 0 and len(set(frames)) == len(frames)
    trial = int(order[4])
    assert trial == {("pp0B", "smile"): 2, ("pp0B", "pout"): 1}.get((donor, name), 4)
    a, b = d["Points3D_ARBM"][[0, trial]]
    faces = d["Faces"].astype(int) - 1
    strain = np.column_stack([d["Deform_ARBM"][k][trial] for k in ("Epc1", "Epc2")])
    ok = np.isfinite(strain).all(axis=1) & np.isfinite((a + b)[faces]).all(axis=(1, 2))
    faces, strain = faces[ok], strain[ok]

    def metric(points):
        tri = points[faces]
        edges = tri[:, 1:] - tri[:, :1]
        return edges @ edges.transpose(0, 2, 1)

    # Validate the sign, principal ordering and finite-strain convention independently.
    eigen = np.linalg.eigvals(np.linalg.solve(metric(a), metric(b)))
    np.testing.assert_allclose(np.sort(eigen, axis=1), 1 + 2 * strain, atol=1e-7)
    ids, remap = np.unique(faces.ravel(), return_inverse=True)
    center = a[ids].mean(axis=0)
    minor = d["Deform_ARBM"]["Epc1vec"][trial][ok]
    np.testing.assert_allclose(np.linalg.norm(minor, axis=1), 1, atol=1e-7)
    return {
        "total": len(ok),
        "trial": trial + 1,
        "frame": frames[trial],
        "sourceIds": (np.flatnonzero(ok) + 1).tolist(),
        "xyz": np.column_stack([a[ids] - center, b[ids] - center]).round(4).tolist(),
        "tri": remap.reshape(-1, 3).tolist(),
        "strain": strain.round(6).tolist(),
        "wave": relief(a[ids], a[faces].mean(axis=1), minor),
    }


def main():
    overview = "Rupani_Data_Overview.xlsx"
    book = cached(overview, BASE + overview + "?download=1", b"PK")
    assert hashlib.md5(book.read_bytes()).hexdigest() == "a87700a7f50fab77bdb129b1ee25eea0"
    trials = {row[3]: row[4:] for row in openpyxl.load_workbook(book).active.values}
    tail = ROOT / "zip_tail"
    if not tail.exists():
        tail.write_bytes(part(2920803561, 2920868560))
    poses = {}
    with zipfile.ZipFile(io.BytesIO(tail.read_bytes())) as archive:
        for donor in ("pp01", "pp03", "pp04", "pp0B"):
            poses[donor] = {}
            for name in ("smile", "open", "pout", "puff"):
                member = f"face/{name}/{donor}/DIC3DPPresults.mat"
                trial = trials["./" + member]
                assert trial[0] == "unstretched - reference" and trial[4] == "stretched - reference"
                poses[donor][name] = mesh(name, donor, archive.getinfo(member))
            print(donor, {k: len(v["tri"]) for k, v in poses[donor].items()})
    data = {"reference": reference(), "poses": poses}
    js = "// Generated by sources/extract_skin.py; sources and methods in README.md.\n"
    js += "const SkinData = " + json.dumps(data, separators=(",", ":"), allow_nan=False) + ";\n"
    js += 'if (typeof module !== "undefined") module.exports = SkinData;\n'
    (ROOT.parent / "skin-data.js").write_text(js, encoding="ascii")
    print(len(js), len(data["reference"]))


if __name__ == "__main__":
    main()
