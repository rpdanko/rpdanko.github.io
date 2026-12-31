"""How a bacterium finds its middle: the Min proteins in a 3-D rod-shaped cell.   Install ezgillespz from a clone, then: python model.py"""
import numpy as np
from ezgillespz import rdme

np.seterr(over="ignore")                    # the random number generator wraps around on purpose
LENGTH = 4.6                                # length of the cell in micrometers: try 9.0
MIND, MINE = round(4000 * LENGTH / 4.6), round(1040 * LENGTH / 4.6)      # a longer cell holds more of both proteins
SECONDS = 120 if LENGTH < 6 else 300        # a long cell needs more time to settle
h, R = 0.1, 0.55                            # side of a voxel and radius of the cell, micrometers

# the voxels whose center lies inside a rod with round caps, and the ones at its surface (the membrane)
z = (np.arange(round(LENGTH / h)) + 0.5) * h - LENGTH / 2
a = np.arange(-5, 6) * h
Z, Y, X = np.meshgrid(z, a, a, indexing="ij")
cell = np.hypot(np.hypot(X, Y), np.maximum(abs(Z) - (LENGTH / 2 - R), 0)) <= R + 1e-9
box = np.pad(cell, 1)
around = [np.roll(box, (i, j, k), (0, 1, 2))[1:-1, 1:-1, 1:-1] for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1)]
wall = cell & ~np.all(around, axis=0)

# constants of Fange & Elf (2006), turned into rates per voxel
per_molar = 1 / (6.022e23 * h**3 * 1e-15)   # one voxel holds h^3 femtolitres
area = 2 * np.pi * 0.525 * (LENGTH - 2 * R) + 4 * np.pi * 0.525**2
rules = [(["DATP", "Wall"], ["Dmem", "Wall"], 0.0125 * area / (wall.sum() * h**3)),   # MinD-ATP lands on the membrane
         (["DATP", "Dmem"], ["Dmem", "Dmem"], 9e6 * per_molar),                       # MinD there recruits more MinD
         (["E", "Dmem"], ["DE"], 5.56e7 * per_molar),                                 # MinE binds MinD on the membrane
         (["DE"], ["DADP", "E"], 0.7),                                                # and throws it off, spent
         (["DADP"], ["DATP"], 0.5)]                                                   # MinD recharges
species = ["DATP", "DADP", "E", "Dmem", "DE", "Wall"]
speed = {"DATP": 2.5, "DADP": 2.5, "E": 2.5, "Dmem": 0.01, "DE": 0.01}                # um^2 per second
home = {s: (wall if s in ("Dmem", "DE") else cell).ravel() for s in speed}

rng = np.random.default_rng(1)
x = np.zeros((cell.size, 6), int)
inside = cell.ravel() / cell.sum()
for s, copies in ((0, MIND // 2), (1, MIND - MIND // 2), (2, MINE)):
    x[:, s] = rng.multinomial(copies, inside)
x[:, 5] = wall.ravel()

sim = rdme.LatticeEngine(rdme.Lattice(cell.shape), species, speed, rules, h=h, masks=home, device="cpu")
sim.choose_scale(x, 0.1, pilot_walkers=1)
print("time   MinD on the membrane, from pole to pole")
total = 0
for t in range(0, SECONDS, 2):
    x = sim.run(x, 1, [2.0], seed=100 + t)[0][0]
    along = x[:, 3:5].sum(1).reshape(len(z), -1).sum(1)
    total = total + along * (t >= 60)
    print("%3d s  " % (t + 2) + "".join(" .:-=+*#%@"[min(9, int(n / MIND * 200))] for n in along))
share = total / total.sum()
print("where the MinD on the membrane spent its time, from pole to pole (each row of # is one tenth of the cell):")
for k, part in enumerate(np.array_split(share, 10)):
    print("  %3d%% to %3d%%  %4.1f%%  " % (10 * k, 10 * k + 10, 100 * part.sum()) + "#" * int(round(200 * part.sum())))
