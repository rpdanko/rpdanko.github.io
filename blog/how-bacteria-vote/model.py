"""How bacteria take a vote: the same 128 cells, with and without walls.   Needs ezgillespz.   python model.py"""
import numpy as np
from ezgillespz import colony

ROOM = 16            # cells in a room: try 32, 64, then 128
DISHES = 200         # dishes of 128 cells
TIME = 150.0         # 1 unit of time = how long a cell stays lit, on average

rooms = DISHES * 128 // ROOM
top = 10 * ROOM + int(12 * (10 * ROOM) ** 0.5) + 41                       # more signal than a room will ever hold
x = (np.arange(top) / (7.0 * ROOM)) ** 4                                  # how well a cell hears each amount of signal
hears = 1 / 64 + (1 - 1 / 64) * x / (1 + x)

m = colony.ColonyModel(["Dark", "Lit"], ["Signal"])                       # what each cell holds, and what a room shares
m.cell_reaction(4.0, cell=("Dark",), pool="Signal", pool_table=hears, pool_bits=30,
                pool_table_strict=True, delta={"Dark": -1, "Lit": +1})    # a dark cell hears the signal and lights up
m.cell_reaction(1.0, cell=("Lit",), delta={"Lit": -1, "Dark": +1})        # a lit cell forgets
m.cell_reaction(1.0, pool_delta={"Signal": +1})                           # every cell leaks a little signal
m.cell_reaction(9.0, cell=("Lit",), pool_delta={"Signal": +1})            # a lit cell makes ten times as much
m.pool_reaction(1.0, reactant="Signal", delta={"Signal": -1})             # the signal breaks down

sim = colony.ColonyEngine(m, C=ROOM, bits=colony.choose_bits(15 * ROOM + top))
lit = round(0.67 * ROOM)                                                  # every room starts lit
cells = np.zeros((rooms, ROOM, 2), int)
cells[:, :lit, 1] = 1
cells[:, lit:, 0] = 1
state = sim.init(rooms, cells=cells, n0=ROOM, pool=[ROOM + 9 * lit], seed=5)
sim.run(state, TIME)
assert not sim.flags(state)
share = state["X"].reshape(rooms, ROOM, 2)[:, :, 1].mean(axis=1)          # the share of cells lit in each room
print("rooms of %d cells: %.0f%% of %d rooms are lit after %g units of time" % (ROOM, 100 * (share > 0.39).mean(), rooms, TIME))
