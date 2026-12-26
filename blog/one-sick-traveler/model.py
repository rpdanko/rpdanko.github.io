"""One patient, thousands of futures.   pip install ezgillespz (from a clone), then: python model.py"""
import numpy as np
import ezgillespz as gg

np.seterr(over="ignore")            # the random number generator wraps around on purpose
TOWN, FUTURES = 1000, 10_000
PASSED_ON = 2.0                     # people one patient infects on average, while everyone else is still susceptible
DAYS_ILL = 7.0                      # average time a person stays infectious

net = """begin parameters
end parameters
begin species
    1 Susceptible() %d
    2 Infected()    1
    3 Recovered()   0
end species
begin reactions
    1 1,2 2,2 %.17g
    2 2   3   %.17g
end reactions
""" % (TOWN - 1, PASSED_ON / DAYS_ILL / TOWN, 1 / DAYS_ILL)

town = gg.NetModel(net, "outbreak")
runs = gg.simulate(town, n=FUTURES, times=[0, 30, 60, 90, 600], seed=1)
assert (runs["Infected"][-1] == 0).all()                        # every outbreak has ended by day 600

size = runs["Recovered"][-1]                                    # everyone who was ever infected
small = size < TOWN / 5
print("the outbreak stayed small in %d of %d futures (1 / %g = %.2f, we got %.3f)"
      % (small.sum(), FUTURES, PASSED_ON, 1 / PASSED_ON, small.mean()))
if small.any() and not small.all():
    print("typical size when small: %d; when it swept through: %d; average over all futures: %d"
          % (np.median(size[small]), np.median(size[~small]), size.mean()))
for low in range(0, TOWN, 50):
    n = ((size > low) & (size <= low + 50)).sum()
    print("%5d to %4d people %6d  %s" % (low + 1, low + 50, n, "#" * int(np.ceil(60 * n / FUTURES))))
