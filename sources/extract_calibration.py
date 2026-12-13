"""Reproduce Rheos' matched-cohort fits. Export statistics, never participant rows."""

import hashlib
import json
from itertools import product
from pathlib import Path

import numpy as np
import pandas as pd
import requests
import statsmodels.api as sm
from bs4 import BeautifulSoup
from PIL import Image
from scipy.stats import rankdata, t


ROOT = Path(__file__).resolve().parent
PMC = "https://pmc-oa-opendata.s3.amazonaws.com/"
PLOS = "https://journals.plos.org/plosone/article/file?type=supplementary&id="
FAN = ("https://mdpi-res.com/d_attachment/cosmetics/cosmetics-13-00004/"
       "article_deploy/html/images/cosmetics-13-00004-g001.png")


def cached(name, url, digest=None, **params):
    path = ROOT / ("calib-" + name)
    if not path.is_file():
        response = requests.get(url, params=params, timeout=90)
        response.raise_for_status()
        path.write_bytes(response.content)
    if digest and hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Source changed: verify {name} before recalibrating")
    return path


def logistic(x, y):
    fit = sm.GLM(y, x, family=sm.families.Binomial()).fit(cov_type="HC0")
    assert fit.converged
    return fit


def evaluate(x, y, region):
    # No random row split: all measurements in one province travel together.
    pred = np.full(len(y), np.nan)
    errors = []
    for group in range(1, 6):
        test = region == group
        fit = logistic(x[~test], y[~test])
        pred[test] = fit.predict(x[test])
        errors.append(np.mean((pred[test] - y[test]) ** 2))
    assert np.isfinite(pred).all()
    cases = y.sum()
    auc = (rankdata(pred)[y].sum() - cases * (cases + 1) / 2) / (cases * (~y).sum())
    bins = []
    for i in range(10):
        mask = np.minimum((pred * 10).astype(int), 9) == i
        if mask.any():
            bins.append([int(mask.sum()), pred[mask].mean(), y[mask].mean()])
    full = logistic(x, y)
    return {
        "beta": full.params, "cov": full.cov_params(),
        "auc": auc, "brier": np.mean((pred - y) ** 2),
        "regions": errors, "bins": bins,
    }


def survey():
    doi = "10.1371/journal.pone.0249506"
    source = cached("plos.xlsx", PLOS + doi + ".s002",
                    "5b95e8d439a98488edf61ca7afb30c643c8e150840d25aa87d016c125ee4a003")
    data = pd.read_excel(source, engine="openpyxl")
    data = data.dropna(subset=["Skin aging grades"])
    # Reconcile the outcome against the Eye wrinkle rows in Table 3.
    counts = pd.crosstab(data.Wrinkle_cat, data["Skin aging grades"])
    assert counts.values.tolist() == [
        [103, 83, 33, 9, 2], [141, 179, 134, 71, 34], [71, 123, 136, 137, 60],
        [22, 53, 72, 87, 47], [58, 107, 191, 386, 379],
    ]
    assert len(data) == 2720 and data.duplicated().sum() == 35
    data = data.drop_duplicates().dropna(subset=["Wrinkle_cat"])
    data = data[data["Uzone moisture"].between(1, 45)]
    assert len(data) == 2681 and data.Elasticity_cat.isin([1, 2, 3]).all()
    y = (data.Wrinkle_cat >= 4).to_numpy()
    age = (data.Age.to_numpy() - 45) / 10
    region = data.AimagSum.to_numpy()
    x = np.column_stack([np.ones(len(y)), age, age ** 2,
                         (data["Uzone moisture"] - 15) / 10,
                         data.Elasticity_cat == 2, data.Elasticity_cat == 3])
    models = {name: evaluate(x[:, cols], y, region) for name, cols in [
        ("age", [0, 1, 2]), ("moisture", [0, 1, 2, 3]),
        ("elasticity", [0, 1, 2, 4, 5]), ("both", list(range(6))),
    ]}
    # Exploratory sensitivity only: a common slope may mask age differences.
    models["interaction"] = evaluate(np.column_stack([x, age[:, None] * x[:, 3:]]), y, region)
    # Separate confounding check; region indicators cannot predict an unseen region.
    extra = np.column_stack([x, data.Gender == 2, data["Time of sun exposure"],
                             2 - data["Tobacco consumption"],
                             pd.get_dummies(region, drop_first=True)])
    ok = np.isfinite(extra).all(axis=1)
    adjusted = logistic(extra[ok], y[ok])
    odds = np.exp(np.column_stack([adjusted.params, adjusted.conf_int()]))
    return {
        "doi": doi, "n": len(y), "cases": int(y.sum()), "models": models,
        "regionN": np.bincount(region)[1:], "adjustedN": int(ok.sum()),
        "adjustedOR": odds[3:6], "adjustedP": adjusted.pvalues[3:6],
    }


def hydration_check(study, project, index_name):
    """Use only clinical metadata. Verify study membership and collapse bilateral rows."""
    index = cached(index_name, "https://www.ebi.ac.uk/ena/portal/api/search",
                   result="sample", query=f'study_accession="{project}"',
                   fields="accession", format="tsv")
    accessions = set(index.read_text().splitlines()[1:])
    people = {}
    seen = set()
    china = study == 11
    moisture = "corneometer_cheek" if china else "corneometer_left_cheek"
    grade = ("grade_of_wrinkles_crows_feet_full_face" if china
             else "grade_of_wrinkles_left_crows_feet")
    for page in range(2 if china else 1):
        path = cached(f"study{study}-{page}.json",
                      "https://www.ebi.ac.uk/biosamples/samples",
                      filter=f"attr:loreal_study:STUDY_{study}", size=100, page=page)
        for item in json.loads(path.read_bytes())["_embedded"]["samples"]:
            key = item["accession"]
            assert key in accessions and key not in seen
            seen.add(key)
            attributes = item["characteristics"]
            person = attributes["host_subject_id"][0]["text"]
            values = [float(attributes[k][0]["text"]) for k in ("host_age", moisture, grade)]
            assert person and people.setdefault(person, values) == values
    assert seen == accessions and len(people) == (200 if china else 29)
    rows = np.array(sorted(people.values()))
    assert np.isfinite(rows).all()

    def association(values):
        ranks = np.column_stack([rankdata(column) for column in values.T])
        r = np.corrcoef(ranks.T)
        a, b = r[0, 1:]
        return (r[1, 2] - a * b) / np.sqrt((1 - a ** 2) * (1 - b ** 2))

    rng = np.random.default_rng(159)
    draws = [association(rows[rng.integers(len(rows), size=len(rows))])
             for _ in range(2000)]
    return {
        "project": project, "n": len(rows), "rho": association(rows),
        "ci": np.quantile(draws, [.025, .975]),
    }


def depth_check():
    """Partial rank associations from Yang et al. Tables 3-5 at the same site."""
    source = cached("12312078.txt", PMC + "PMC12312078.1/PMC12312078.1.xml",
                    "105173e4b30531a5dbec527dfe0105dcb54331d167ce92be5537624c4e6f848c")
    tables = BeautifulSoup(source.read_bytes(), "xml").select("table")

    def cell(table, row, col):
        td = tables[table - 1].select("tr")[row].select("td")[col]
        return float(td.text.strip().rstrip("*").replace("\u2212", "-"))

    result = {"doi": "10.1111/jocd.70354", "n": 65}
    for i, metric in [(1, "Ra"), (3, "Rz")]:
        age = cell(3, i, -2)
        result[metric] = {}
        for name, row in [("water", 1), ("recoil", 13)]:
            a = cell(4, row, -2)
            b = cell(5, row + 1, -8 + 2 * i)
            partial = (b - age * a) / np.sqrt((1 - a ** 2) * (1 - age ** 2))
            result[metric][name] = [b, partial]
    np.testing.assert_allclose(result["Rz"]["recoil"][0], -.336)
    return result


def fan():
    """Invert the published Fig 1a color scale; do not synthesize participant rows."""
    image = cached("heatmap.png", FAN,
                   "72703b1bc96aa15d4dec3f481187f7f9099b60946c19b2c8dc509f70f6bd6ae2")
    pixels = np.asarray(Image.open(image))
    ramp = np.median(pixels[212:454, 1415:1450], axis=1)

    def rho(i, j):
        if i == j:
            return 1.
        x, y = 383 + 58 * min(i, j), 110 + 71 * max(i, j)
        color = np.median(pixels[y-19:y+20, x-18:x+19], axis=(0, 1))
        distances = np.linalg.norm(ramp - color, axis=1)
        assert distances.min() < 3
        return (332 - (212 + distances.argmin())) / 122.5

    # Check the inverse color map against the four numeric labels in panels b-e.
    labels = [rho(i, 0) for i in [13, 14, 16, 19]]
    np.testing.assert_allclose(labels, [.368, .277, .333, .303], atol=.004)
    results = {"doi": "10.3390/cosmetics13010004", "n": 60}
    for outcome, channel in [("Rz", 1), ("Ra", 2)]:
        keys = [20, 12, 0, channel]  # SAAID, Cutometer Q3, corneometry, roughness
        r = np.array([[rho(i, j) for j in keys] for i in keys])
        inv = np.linalg.inv(r[:3, :3])
        beta = inv @ r[:3, 3]
        r2 = beta @ r[:3, 3]
        margin = t.ppf(.975, 56) * np.sqrt(np.diag(inv) * (1 - r2) / 56)
        limits = []
        for offsets in product([-.01, .01], repeat=6):
            change = np.zeros_like(r)
            change[np.triu_indices(4, 1)] = offsets
            alt = r + change + change.T
            assert np.linalg.eigvalsh(alt).min() > 0
            b = np.linalg.solve(alt[:3, :3], alt[:3, 3])
            limits.append(b @ alt[:3, 3])
        results[outcome] = {
            "r": r, "beta": beta, "r2": r2, "margin": margin,
            "sensitivity": [min(limits), max(limits)],
        }
    return results


def zhang():
    source = cached("547.txt", PMC + "PMC13696618.1/PMC13696618.1.xml",
                    "ec25a353112bf711aeadff41c7d81a281950dd080f97e2ad69ee75523133fde1")
    article = BeautifulSoup(source.read_bytes(), "xml")
    rows = article.select("table")[-1].select("tr")
    results = {"doi": "10.1007/s13555-026-01931-7", "n": 547}
    for tr in rows[1:]:
        cells = [" ".join(td.text.split()).replace("\u2212", "-") for td in tr.select("td")]
        if cells and cells[0] == "Eye corner zone":
            results["eye"] = {}
        elif "eye" in results and cells and cells[0] in ["R2", "Hydration", "Wrinkle gradinga"]:
            metric = cells[0].split()[0]
            results["eye"][metric] = [float(cells[i]) for i in [1, 2, 4, 6]]
    assert results["eye"]["Wrinkle"] == [2.875, -.036, .73, .144]
    # Supplementary Table 3 (eye corner): loadings, not scoring coefficients.
    # Use only in the forward direction from component scores to signal profiles.
    results["loadings"] = {
        "SHG": [.114, -.444], "AF": [-.258, .755], "SAAID": [.245, -.833],
    }
    return results


def clean(value):
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()}
    if isinstance(value, (list, np.ndarray)):
        return [clean(v) for v in value]
    if isinstance(value, (float, np.floating)):
        return round(float(value), 9)
    return int(value) if isinstance(value, np.integer) else value


if __name__ == "__main__":
    summary = clean({
        "fan": fan(), "zhang": zhang(), "survey": survey(), "depth": depth_check(),
        "checks": [hydration_check(11, "PRJEB71520", "ena.txt"),
                   hydration_check(14, "PRJEB71684", "fr1.txt")],
    })
    text = json.dumps(summary, allow_nan=False, separators=(",", ":"))
    output = ROOT.parent / "calibration-data.js"
    output.write_text(
        "// Generated by sources/extract_calibration.py. Aggregate estimates only.\n"
        f"const CalibrationData = {text};\n"
        'if (typeof module !== "undefined") module.exports = CalibrationData;\n',
        encoding="utf-8",
    )
    print(summary["checks"], summary["zhang"])
    print({k: v["brier"] for k, v in summary["survey"]["models"].items()})
