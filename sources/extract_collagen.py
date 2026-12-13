"""Rebuild the collagen panels and measurement tables from published figures.

Offline only. See README.md for source URLs, attribution and limitations.
"""

import hashlib
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image
from PyPDF2 import PdfReader


ROOT = Path(__file__).resolve().parent
CHECKSUMS = {
    "he-2023.xml": "6312d452102f1c38b225e1808fcdb3d6a945f5d86d579a3cd0de847353e315bb",
    "he-fig1.png": "1842db0e10f60db04d2cf23d3b93efa6d73d59dbb68dbb867154ff5073560a83",
    "zhou-fig6.png": "0966a7ddd8112b4c3cbec0ab26f81a22dd6fff120ba35971b7eb88c8cbf034ce",
    "zhou-supplement.pdf": "cd3fd874164f0aa474a19c7667ff65ed7abe0b17c2f87aa1f5e2834153052ac3",
}


def bundle_measurements():
    """Reticular dermis: use the numeric results, not the inconsistent percent wording."""
    article = ET.parse(ROOT / "he-2023.xml")
    results = next(text for p in article.findall("./body//p")
                   if "In the aged reticular dermis" in (text := "".join(p.itertext())))
    stiffness = re.findall(r"([0-9.]+)mN/nm\xb1([0-9.]+)", results)
    hardness = re.findall(r"([0-9.]+)GPa\xb1([0-9.]+)", results)
    assert len(stiffness) == len(hardness) == 2
    return [dict(group=group, stiffness=float(stiffness[i][0]),
                 stiffnessSEM=float(stiffness[i][1]), hardness=float(hardness[i][0]),
                 hardnessSEM=float(hardness[i][1]))
            for group, i in [("younger", 1), ("older", 0)]]


def samples():
    """First 13 fields through the collagen orientation column of Table S1."""
    pdf = PdfReader(str(ROOT / "zhou-supplement.pdf"))
    text = pdf.pages[2].extract_text()
    assert "Table S1" in text and "Thickness: 0.8 mm" in text
    rows = []
    for line in text.splitlines():
        if not re.match(r"^S\d+ ", line):
            continue
        fields = line.replace("\u25e6", " ").replace("\xb1", " ").split()
        assert fields[0] == f"S{len(rows) + 1}"
        rows.append(dict(
            id=fields[0], age=int(fields[2]),
            e1=None if fields[3] == "\u2013" else float(fields[3]),
            e2=float(fields[4]), maxStress=float(fields[5]),
            maxStrain=float(fields[6]), midStrain=float(fields[7]),
            density=float(fields[8]), thickness=float(fields[9]),
            thicknessSE=float(fields[10]), orientation=float(fields[11]),
            angle=float(fields[12]),
        ))
    assert len(rows) == 24
    return rows


def panels():
    he = Image.open(ROOT / "he-fig1.png")
    zhou = Image.open(ROOT / "zhou-fig6.png")
    # Keep the inset arrows and scale bars separately. The overview stops
    # before the overlaid inset and scale bar. No filtering or recoloring.
    for name, box in {
        "afm-young": (562, 832, 988, 1192),
        "afm-older": (1185, 834, 1611, 1194),
        "inset-young": (824, 1195, 1071, 1416),
        "inset-older": (1436, 1198, 1682, 1417),
        "stain-young": (2, 410, 424, 742),
        "stain-older": (436, 410, 856, 742),
    }.items():
        he.crop(box).save(ROOT / f"{name}.png")
    for strain, left in zip([10, 15, 30, 40], [122, 516, 907, 1304]):
        zhou.crop((left, 41, left + 374, 416)).save(ROOT / f"shg-{strain}.png")


def read_graphs():
    # Pixel y of the six marker centers in each group, Fig 1f, original PNG.
    # The 0 and 100 nm ticks are at y = 2498 and 2014. Not paired observations.
    markers = {
        "papillary": [[2371, 2389, 2442, 2452, 2453, 2465],
                      [2149, 2183, 2194, 2242, 2244, 2314]],
        "reticular": [[2320, 2321, 2338, 2341, 2373, 2438],
                      [2070, 2103, 2118, 2139, 2153, 2189]],
    }
    roughness = {layer: [[round((2498 - y) / 4.84, 1) for y in group]
                         for group in groups] for layer, groups in markers.items()}
    # Red collagen markers only, Fig 6d, original PNG right ordinate.
    # 0.00 at y=1463 and 0.35 at y=1012. No inference from image brightness.
    oi = [round((1463 - y) * 0.35 / 451, 3)
          for y in (1288, 1258, 1238, 1263, 1254, 1190, 1171, 1101)]
    return roughness, oi


def angular_profiles():
    """Approximate in-plane collagen distributions, Zhou Fig. 6B, upper panel."""
    # Read curve centers at x=103,113,...,453 px (5-degree bin midpoints).
    # The grey curve is obscured at 47.5 deg; bridge its two visible neighbors.
    # y=1000 represents 1.0% and y=1180 represents 0.2% per degree.
    pixels = {
        10: [1100, 1109, 1112, 1113, 1112, 1110, 1110, 1108, 1110, 1113, 1116, 1122,
             1126, 1130, 1132, 1132, 1130, 1126, 1120, 1120, 1114, 1106, 1096, 1084,
             1072, 1060, 1050, 1047, 1048, 1054, 1066, 1075, 1086, 1094, 1098, 1096],
        15: [1085, 1094, 1099, 1101, 1101, 1102, 1102, 1103, 1107, 1112, 1119, 1126,
             1132, 1137, 1140, 1142, 1141, 1138, 1134, 1134, 1132, 1126, 1116, 1104,
             1089, 1072, 1057, 1044, 1041, 1044, 1052, 1062, 1070, 1078, 1083, 1081],
        30: [1041, 1049, 1052, 1052, 1052, 1058, 1064, 1077, 1093, 1108, 1124, 1136,
             1145, 1152, 1156, 1158, 1158, 1154, 1150, 1152, 1151, 1148, 1143, 1135,
             1124, 1111, 1098, 1085, 1074, 1067, 1062, 1059, 1059, 1058, 1053, 1042],
        40: [1008, 1018, 1025, 1031, 1039, 1052, 1068, 1087, 1104, 1122, 1137, 1149,
             1158, 1164, 1168, 1170, 1170, 1166, 1161, 1166, 1166, 1163, 1158, 1150,
             1139, 1124, 1107, 1088, 1069, 1056, 1048, 1044, 1041, 1037, 1031, 1015],
    }
    profiles = {}
    for strain, heights in pixels.items():
        weights = [1225 - y for y in heights]
        assert len(weights) == 36 and min(weights) > 0
        assert 0.95 < sum(weights) * 5 / 22500 < 1.05
        profiles[strain] = [round(w / sum(weights), 8) for w in weights]
    return profiles


if __name__ == "__main__":
    for file, digest in CHECKSUMS.items():
        assert hashlib.sha256((ROOT / file).read_bytes()).hexdigest() == digest
    roughness_nm, index = read_graphs()
    data = dict(samples=samples(), roughness=roughness_nm, bundles=bundle_measurements(),
                s22Angles=angular_profiles(),
                s22Orientation=list(zip([0, 10, 15, 20, 25, 30, 35, 40], index)))
    panels()
    (ROOT.parent / "collagen-data.js").write_text(
        "// Generated by sources/extract_collagen.py. Do not edit by hand.\n"
        "const CollagenData = " + json.dumps(data, indent=4) + ";\n"
        'if (typeof module !== "undefined") module.exports = CollagenData;\n',
        encoding="utf8",
    )
