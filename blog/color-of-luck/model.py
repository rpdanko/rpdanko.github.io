"""The color of luck: seven equal colors grow over empty ground.   pip install ezgillespz (from a clone), then: python model.py"""
import numpy as np
from ezgillespz import rdme

np.seterr(over="ignore")            # the random number generator wraps around on purpose
L, MEALS, WORLDS, TIME = 160, 16, 12, 130.0       # sites per side, births each site can feed, worlds, division times
HOP = 0.05                          # hops per division time to each neighbouring site: try your own
RADIUS = 12                         # size of the drop we start from: try 3, then 20

colors = ["coral", "teal", "amber", "violet", "sky", "white", "magenta"]
rules = [([c, "Food"], [c, c], 1 / MEALS) for c in colors]            # the same rate for every color
plate = rdme.Lattice((L, L))
sim = rdme.LatticeEngine(plate, colors + ["Food"], {c: HOP for c in colors}, rules, device="cpu")

y, x = np.indices((L, L)) - (L - 1) / 2
drop = (x**2 + y**2 <= RADIUS**2).ravel()
start = np.zeros((L * L, 8), int)
start[drop, :7] = np.random.default_rng(3).multinomial(MEALS, [1 / 7] * 7, size=drop.sum())
start[~drop, 7] = MEALS                                             # no cells out there, only food

full = np.zeros_like(start)
full[:, 0] = MEALS
sim.choose_scale(full, 0.01, pilot_walkers=1)                          # leave numerical room for a full plate
end = sim.run(start, WORLDS, [TIME], seed=5)[0]                        # (worlds, sites, colors and food)

print("in the drop:       " + "  ".join("%s %d" % p for p in zip(colors, start.sum(axis=0))))
for w, X in enumerate(end):
    edge = X[X[:, 7] > 0, :7].sum(axis=0)                          # cells that still have food beside them
    share = 100 * edge / edge.sum()
    print("world %2d: %d colors left on the edge, %s leads with %2.0f%%"
          % (w + 1, (edge > 0).sum(), colors[share.argmax()], share.max()))

try:                                                                   # a picture of the first world, if you have matplotlib
    import matplotlib.pyplot as plt
    rgb = np.array([[255, 107, 94], [45, 200, 178], [255, 200, 87], [167, 139, 250], [96, 180, 255], [240, 240, 245], [236, 90, 170]])
    cells = end[0][:, :7]
    picture = rgb[cells.argmax(axis=1)] * (cells.sum(axis=1) > 0)[:, None]
    plt.imsave("colony.png", picture.reshape(L, L, 3).astype(np.uint8))
    print("saved colony.png")
except ImportError:
    pass
