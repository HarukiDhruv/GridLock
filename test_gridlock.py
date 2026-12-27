import tempfile
import time
import unittest
from pathlib import Path
from engine import City, SCENARIOS, paths, route
import storage

class SimulationTests(unittest.TestCase):
    def test_closed_edge(self):
        from geography import CLOSURES
        a,b = next(iter(CLOSURES))
        _, parents = paths(a,(a,b))
        self.assertGreater(len(route(parents,a,b)),1)

    def test_replay_and_lifecycle(self):
        a,b=City(),City()
        for c in (a,b):
            for i in range(160):
                if i in (35,50,65):
                    c.scenario(SCENARIOS[(i-35)//15])
                c.tick()
                assignments=[r["order"] for r in c.riders if r["order"]]
                self.assertEqual(len(assignments),len(set(assignments)))
        self.assertEqual(a.orders,b.orders)
        self.assertEqual(a.history,b.history)
        for o in a.orders.values():
            stages=["Created","Preparing","Ready","Assigned","PickedUp","InTransit","Delivered"]
            self.assertEqual(list(o["times"]),stages[:len(o["times"])])
            self.assertEqual(list(o["times"].values()),sorted(o["times"].values()))

    def test_scenario_effects(self):
        counts=[]
        for scenario in (None,*SCENARIOS):
            c=City()
            if scenario:
                c.scenario(scenario)
            for _ in range(15):
                c.tick()
            counts.append(len(c.orders))
            if scenario=="Rider shortage":
                self.assertEqual(sum(r["offline"] for r in c.riders),10)
            if scenario=="Road closure":
                self.assertIsNotNone(c.closed)
            for _ in range(16):
                c.tick()
            self.assertFalse(c.active)
        self.assertGreater(counts[1],counts[0])

    def test_monsoon_slows_road_progress(self):
        dry,wet=City(),City()
        for city in (dry,wet):
            for _ in range(180):
                city.tick()
        wet.scenario("Monsoon")
        for _ in range(20):
            dry.tick()
            wet.tick()
        self.assertEqual(len(wet.orders),len(dry.orders))
        self.assertLess(wet.history[-1]["delivered"],dry.history[-1]["delivered"])
        wet.scenario("Baseline")
        self.assertFalse(wet.active)

    def test_closures_keep_all_operating_points_connected(self):
        from geography import NODES,CLOSURES,ROADS
        for closed,blocked in CLOSURES.items():
            for start in range(len(NODES)):
                dist,parent=paths(start,closed)
                self.assertEqual(len(dist),len(NODES))
                self.assertTrue(all((a,b) in ROADS and (a,b) not in blocked for b,a in parent.items()))

    def test_recorded_scenario_replay(self):
        import asyncio,os
        from unittest.mock import patch
        from app import Run,Config,replay,runs
        with tempfile.TemporaryDirectory() as temp, patch.dict(os.environ,GRIDLOCK_DB=str(Path(temp)/"replay.sqlite")),patch.object(storage,"DSN",None):
            storage.init()
            origin=Run(Config())
            for minute,name in [(180,"Monsoon"),(185,"Road closure"),(190,"Dinner rush")]:
                while origin.city.minute<minute:
                    origin.advance()
                origin.inputs.append(dict(minute=minute,name=name))
                origin.city.scenario(name)
            for _ in range(8):
                origin.advance()
            origin.commit(0)
            snapshot=asyncio.run(replay(origin.id,198))
            self.assertEqual(snapshot["orders"],origin.snapshot()["orders"])
            self.assertEqual(snapshot["riders"],origin.snapshot()["riders"])
            self.assertEqual(snapshot["metrics"],origin.snapshot()["metrics"])
            runs.pop(snapshot["id"])

    def test_persistence_and_deduplication(self):
        from unittest.mock import patch
        import os
        with tempfile.TemporaryDirectory() as temp, patch.dict(os.environ,GRIDLOCK_DB=str(Path(temp)/"test.sqlite")),patch.object(storage,"DSN",None):
            storage.init()
            self.check_store("test")

    def check_store(self,id):
        c=City()
        for _ in range(10):
            c.tick()
        snapshot=dict(orders=list(c.orders.values()))
        for _ in range(2):
            storage.save(id,snapshot,c.pending,c.history)
        self.assertEqual(storage.read(id),snapshot)
        self.assertEqual(storage.read(id,True),c.history)
        with storage.connection() as db:
            count=db.execute(storage.sql("SELECT count(*) FROM events WHERE run_id=?"),(id,)).fetchone()[0]
            self.assertEqual(count,len(c.pending))

if __name__=="__main__":
    unittest.main()
