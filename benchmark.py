"""Measure an unpaced seeded run with one transaction per simulated minute."""
from time import perf_counter
from uuid import uuid4
from dotenv import load_dotenv

load_dotenv(".env")
from engine import City
import storage


def benchmark():
    storage.init()
    c = City(42, 100, 500)
    run_id = uuid4().hex
    start = perf_counter()
    while not c.history or c.history[-1]["delivered"] < c.limit:
        c.tick()
        snapshot = dict(id=run_id, minute=c.minute, seed=c.seed, running=False,
                        metrics=c.history[-1], riders=c.riders, orders=list(c.orders.values()))
        storage.save(run_id, snapshot, c.pending, c.history[-1:])
        c.pending.clear()
    elapsed = perf_counter() - start
    print(f"100 riders, 500 delivered orders, {c.minute} ticks, {c.seq} events")
    print(f"{elapsed:.2f} seconds, {c.seq / elapsed:.1f} events/second")


if __name__ == "__main__":
    benchmark()
