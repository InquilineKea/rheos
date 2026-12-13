"""Ammam et al. (2024), 10.1098/rsos.231712, Figshare collection 7249293, CC BY 4.0."""

import hashlib
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from scipy.optimize import least_squares
from scipy.signal import lfilter


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "rsos231712_si_002.txt"
SHA = "04b285811d0238a6a22882090559f8a4988fdb601dc114567d80982774f47192"
URL = "https://ndownloader.figshare.com/files/46495416"
DT = .04


def observations():
    raw = SOURCE.read_bytes() if SOURCE.exists() else urlopen(URL, timeout=60).read()
    if hashlib.sha256(raw).hexdigest() != SHA:
        raise ValueError("Unexpected Ammam supplement")
    if not SOURCE.exists():
        SOURCE.write_bytes(raw)
    labels = raw.decode("ascii").splitlines()[0].split("\t")[::3]
    data = np.loadtxt(SOURCE, skiprows=2).reshape(-1, len(labels), 3)
    time = data[:, 0, 0]
    if not (data.shape == (8501, 24, 3) and np.isfinite(data).all()
            and np.allclose(data[:, :, 0], time[:, None])
            and np.allclose(data[:, :, 1], np.minimum(time, 4.)[:, None])
            and np.allclose(time, np.arange(len(time)) * .004)):
        raise ValueError("Unexpected displacement or sampling interval")
    people = sorted(set(label.rsplit("-", 1)[0] for label in labels))
    # Both directions stay in the same split. Hold out the third index within
    # each of four sex/group combinations, independent of the force readings.
    train, test = [], []
    for person in people:
        ids = [labels.index(person + "-" + angle) for angle in ("45", "135")]
        force = data[::10, ids, 2] - data[0, ids, 2]
        (test if person[1] == "3" else train).append(force.mean(axis=1))
    if len(train) != 8 or len(test) != 4:
        raise ValueError("Invalid participant split")
    return time[::10], np.array(train), np.array(test)


def response(elastic, params):
    """Two exponential branches excited by linear changes in backbone force."""
    gain, fast, slow, t_fast, t_slow = params
    force = elastic * gain
    delta = np.diff(force, prepend=0.)
    y = (1 - fast - slow) * force
    for share, tau in ((fast, t_fast), (slow, t_slow)):
        a = np.exp(-DT / tau)
        y += share * lfilter([(1-a)*tau/DT], [1., -a], delta)
    return y


def fit(time, train, elastic):
    # Equal aggregate weight for ramp and hold, not for every recording frame.
    target = train.mean(axis=0)
    weight = np.where(time <= 4, np.sqrt(30 / 4), 1.)

    def unpack(x):
        gain, total, frac, t1, t2 = x
        return [gain, total*frac, total*(1-frac), t1, t2]

    def residual(x):
        return (response(elastic, unpack(x)) - target) * weight

    result = least_squares(residual, [2 * target.max() / elastic.max(), .7, .6, .5, 9.],
                           bounds=([0, 0, 0, .04, 2.], [np.inf, .97, 1., 2., 90.]))
    if not result.success:
        raise ValueError(result.message)
    return float(np.mean(result.fun**2)**.5), unpack(result.x)
