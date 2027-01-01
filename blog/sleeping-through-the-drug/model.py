"""Cleared, or not: grow colonies from one cell, dose them with a drug that kills growing cells, and count.

pip install ezgillespz (from a clone), then: python model.py

Four rules, each a reaction that ezgillespz plays out one event at a time, for every cell in every colony:
  a growing cell divides                       G -> G + G       GROW per hour
  a growing cell falls asleep                  G -> S           ASLEEP per hour
  a sleeping cell wakes up                     S -> G           WAKE per hour
  the drug kills growing cells, never sleepers G + Drug -> Drug KMAX x GROW per hour, while the drug is there
The drug is a switch: one Drug molecule while it is on, none after the wash. The run has two phases (grow, then dose);
the state at the end of the first is the start of the second."""
import numpy as np
import ezgillespz as gg

ASLEEP = 6.57e-5     # how often a growing cell falls asleep, per hour: try 1e-4, then 1e-3
#                      chosen so that the same share of a growing culture is asleep as in our toxin model (4.8e-5)
WAKE = 0.33          # how often a sleeping cell wakes, per hour (measured: Windels et al. 2019)
GROW = 1.04          # divisions per hour (a doubling every 40 minutes)
KMAX = 5             # the drug kills a growing cell at KMAX times its growth rate
HOURS_GROW = 9.5     # one cell grows into a colony of about 20,000
HOURS_DOSE = 3.0
COLONIES = 2000

NET = """begin species
1 G() 1
2 S() 0
3 Drug() 0
end species
begin reactions
1 1 1,1 %r
2 1 2 %r
3 2 1 %r
4 1,3 3 %r
end reactions
"""


def colonies(n, asleep=ASLEEP, seed=2027):
    """Grow n colonies from one cell each, then dose them. Returns sleepers at the dose and survivors at the end."""
    model = gg.NetModel(NET % (GROW, asleep, WAKE, KMAX * GROW), "colony")
    model.set_scale(40)                                            # rates in steps of 2^-40 per hour: room for ~500,000 cells
    engine = gg.make_engine(model, "generated")
    X = gg.tile(model.x0, n)
    grown = engine.segment(X, seed, HOURS_GROW)                    # phase 1: no drug
    X = grown["X"].copy()
    asleep_at_dose = X[:, 1].copy()
    X[:, 2] = 1                                                    # the drug goes in
    dosed = engine.segment(X, seed + 1, HOURS_DOSE)                # phase 2: a new seed for a new phase
    assert grown["flag"] is None and dosed["flag"] is None
    return asleep_at_dose, dosed["X"][:, 0] + dosed["X"][:, 1]


if __name__ == "__main__":
    asleep, alive = colonies(COLONIES)
    back = alive > 0
    print("%d colonies, each grown from one cell for %g hours, then dosed for %g hours" % (COLONIES, HOURS_GROW, HOURS_DOSE))
    print("                       cleared   grew back")
    for name, rows in (("none asleep at dose", asleep == 0), ("some asleep at dose", asleep > 0)):
        print("%-21s %9d %11d" % (name, (rows & ~back).sum(), (rows & back).sum()))
    print("cleared: %.1f in 100 colonies" % (100 * (~back).mean()))
