"""Render the two image-Y hold experiments from export.js for web and print."""

import csv
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
from matplotlib import pyplot as plt


ROOT = Path(__file__).resolve().parent
INK = "#142e38"
MUTED = "#526870"
STATES = [("reference", "#006e68", "-"), ("edited", "#af4916", (0, (5, 2)))]


def render():
    with (ROOT / "trajectories.csv").open(encoding="ascii") as stream:
        rows = [r for r in csv.DictReader(stream) if r["axis"] == "y" and 4 <= float(r["time_s"]) <= 34]
    fig, axes = plt.subplots(2, 1, figsize=(7.5, 6.9))
    fig.subplots_adjust(left=.095, right=.835, bottom=.11, top=.84, hspace=.62)
    fig.text(.055, .946, "Same collagen mass, two loading tests", color=INK,
             fontsize=16, weight="bold")
    for ax, mode, name, column, scale, ticks, suffix in [
        (axes[0], "extension", "A    Force at 20% stretch", "force_equiv_N", 1, [0, 2, 4, 6], " N"),
        (axes[1], "force", "B    Stretch at 0.6 N", "strain", 100, [0, 4, 8, 12, 16], "%"),
    ]:
        ax.set_title(name, color=INK, fontsize=12, weight="bold", loc="left", pad=10)
        ax.set_xlim(0, 30)
        ax.set_ylim(0, ticks[-1]*1.12)
        ax.set_xticks(range(0, 31, 5))
        ax.set_yticks(ticks)
        ax.tick_params(length=0, labelsize=10, colors=MUTED, pad=6)
        ax.grid(axis="y", color="#dee7e8", linewidth=.8)
        for spine in ax.spines.values():
            spine.set_visible(False)
        for state, color, style in STATES:
            trace = [r for r in rows if r["mode"] == mode and r["state"] == state]
            t = [float(r["time_s"])-4 for r in trace]
            y = [float(r[column])*scale for r in trace]
            ax.plot(t, y, color=color, ls=style, lw=2.4, label=state.capitalize())
            ax.plot(t[-1], y[-1], "o", color=color, ms=5, clip_on=False)
            ax.text(30.7, y[-1], f"{y[-1]:.2f}{suffix}", color=color, size=11,
                    weight="bold", va="center")
    fig.legend(*axes[0].get_legend_handles_labels(), loc="center left",
               bbox_to_anchor=(.035, .903), frameon=False, ncol=2, fontsize=10.5)
    axes[1].set_xlabel("Seconds into the hold", color=MUTED, labelpad=8, fontsize=10.5)
    fig.text(.055, .015, "RHEOS    /    Image Y    /    Simulated response, equivalent 20 mm test",
             fontsize=9, color=MUTED)
    fig.savefig(ROOT / "grip-tests.png", dpi=300)
    plt.close(fig)


if __name__ == "__main__":
    render()
