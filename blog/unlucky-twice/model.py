"""Unlucky twice: cast rotors with flaws at random places, and measure the damage the way the factory did.   python model.py"""
import numpy as np

BARS = 20            # bars in a rotor: try 15, then 40
FLAWS = 0.13         # flaws per casting, on average: try 0.02, then 0.5
EXTRA = 1.5          # a flaw covers 1 bar, plus this many more on average
CASTINGS = 100_000

rng = np.random.default_rng(1989)


def cast():
    """One rotor. Returns the number of flaws, and a ring of True (bad bar) and False (good bar)."""
    bad, flaws = np.zeros(BARS, bool), rng.poisson(FLAWS)
    for _ in range(flaws):
        size, start = 1 + rng.poisson(EXTRA), rng.integers(BARS)
        bad[(start + np.arange(size)) % BARS] = True
    return flaws, bad


def width(bad):
    """The shortest stretch that holds every bad bar. Good bars in between are counted too."""
    at = np.flatnonzero(bad)
    gaps = np.diff(np.append(at, at[0] + BARS)) - 1            # runs of good bars between neighboring bad ones
    return BARS - gaps.max()


one, more = np.zeros(10, int), np.zeros(10, int)               # rotors by width; the last box is "9 or more"
for _ in range(CASTINGS):
    flaws, bad = cast()
    if flaws:
        (one if flaws == 1 else more)[min(9, width(bad))] += 1

total = one.sum() + more.sum()
print("%d castings, %d bad: 1 in %.1f" % (CASTINGS, total, CASTINGS / total))
print("width   one flaw   two or more")
for w in range(1, 10):
    print("%4d%s %9d %12d" % (w, "+" if w == 9 else " ", one[w], more[w]))
print("of the widest rotors, %.0f in 100 had two flaws or more" % (100 * more[9] / (one[9] + more[9])))
