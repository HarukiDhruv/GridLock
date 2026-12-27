"""Deterministic, minute-step logistics simulation on cached OSRM road geometry."""
from collections import Counter, deque
from datetime import datetime, timedelta, timezone
from heapq import heappop, heappush
from random import Random

from geography import CLOSURES, NEIGHBORS, NODES, ROADS, ZONES, MERCHANTS

SCENARIOS = ("Dinner rush", "Road closure", "Rider shortage", "Monsoon")
START = datetime(2027, 1, 1, 10, 30, tzinfo=timezone.utc)

def cost(a,b):
    return ROADS[a,b]["minutes"]

def paths(start, closed):
    queue, dist, parent = [(0, start)], {start: 0}, {}
    while queue:
        d, a = heappop(queue)
        if d != dist[a]:
            continue
        for b in NEIGHBORS[a]:
            nd = d + cost(a, b)
            if (a,b) not in CLOSURES.get(closed, ()) and nd < dist.get(b, 100000):
                dist[b], parent[b] = nd, a
                heappush(queue, (nd, b))
    return dist, parent


def route(parent, a, b):
    result = []
    while b != a:
        result.append(b)
        b = parent[b]
    return result[::-1]


class City:
    def __init__(self, seed=42, count=20, limit=500):
        self.seed, self.limit = seed, limit
        rng = Random(seed)
        self.riders = [dict(id=i+1, node=rng.randrange(len(NODES)), order=None, route=[], progress=0, offline=False) for i in range(count)]
        self.orders, self.active, self.history = {}, {}, []
        self.minute = self.seq = self.busy = self.online = 0
        self.pending, self.feed = [], deque(maxlen=60)
        self.closed = None
        self.cache = {}

    def emit(self, kind, **payload):
        self.seq += 1
        e = dict(event_id=f"evt_{self.seq}", schema_version=1, event_type=kind, minute=self.minute,
                 occurred_at=(START + timedelta(minutes=self.minute)).isoformat(), payload=payload)
        self.pending.append(e)
        self.feed.appendleft(e)

    def network(self, node):
        if node not in self.cache:
            self.cache[node] = paths(node, self.closed)
        return self.cache[node]

    def scenario(self, name):
        if name in self.active:
            return
        for previous in list(self.active):
            self.emit("scenario_ended", scenario=previous)
        self.active.clear()
        if self.closed:
            self.emit("road_reopened", road=self.closed)
        self.closed = None
        self.cache.clear()
        if name == "Baseline":
            return
        self.active[name] = self.minute + 30
        self.emit("scenario_started", scenario=name)
        if name == "Road closure":
            candidates = [(r["node"],r["route"][0]) for r in self.riders if r["route"]]
            self.closed = next((k for k in candidates if k in CLOSURES),next(iter(CLOSURES)))
            self.cache.clear()
            self.emit("road_closed", road=self.closed)
            for r in self.riders:
                path = r["route"]
                if path and any(k in CLOSURES[self.closed] for k in zip([r["node"]]+path,path)):
                    # Finish the current segment if already moving. Reroute at its end.
                    start = path[0] if r["progress"] else r["node"]
                    r["route"] = ([start] if r["progress"] else []) + route(self.network(start)[1], start, path[-1])

    def transition(self, o, state, event):
        o["status"] = state
        o["times"][state] = self.minute
        self.emit(event, order_id=o["id"], rider_id=o["rider"], zone_id=o["zone"])

    def tick(self):
        self.minute += 1
        for name, end in list(self.active.items()):
            if self.minute >= end:
                del self.active[name]
                self.emit("scenario_ended", scenario=name)
                if name == "Road closure":
                    self.emit("road_reopened", road=self.closed)
                    self.closed = None
                    self.cache.clear()
        rng = Random(f"{self.seed}/{self.minute}")
        arrivals = int(rng.random() < .62) + (rng.randrange(1, 3) if "Dinner rush" in self.active else 0)
        for _ in range(min(arrivals, self.limit-len(self.orders))):
            pickup, dest = rng.choice(MERCHANTS), rng.randrange(len(NODES))
            if dest == pickup:
                dest = (dest+1)%len(NODES)
            i = len(self.orders)+1
            o = dict(id=i,pickup=pickup,dest=dest,zone=pickup,created=self.minute,
                     due=self.minute+32,ready=self.minute+rng.randint(3,8),rider=None,times={},road_km=0,corridors={})
            self.orders[i] = o
            self.transition(o,"Created","order_created")
            self.transition(o,"Preparing","preparation_started")
        for r in self.riders:
            offline = "Rider shortage" in self.active and r["id"]%2 == 0 and r["order"] is None
            if offline != r["offline"]:
                self.emit("rider_offline" if offline else "rider_online",rider_id=r["id"])
            r["offline"] = offline
        for o in self.orders.values():
            if o["status"] == "Preparing" and o["ready"] <= self.minute:
                self.transition(o,"Ready","order_ready")
            if o["status"] == "Ready":
                free = [r for r in self.riders if r["order"] is None and not r["offline"]]
                if free:
                    r = min(free,key=lambda r:self.network(r["node"])[0][o["pickup"]])
                    r["order"], o["rider"] = o["id"], r["id"]
                    r["route"] = route(self.network(r["node"])[1],r["node"],o["pickup"])
                    self.transition(o,"Assigned","rider_assigned")
            if o["status"] != "Delivered" and self.minute == o["due"]+1:
                self.emit("delivery_delayed",order_id=o["id"])
        for r in self.riders:
            self.online += not r["offline"]
            if r["order"] is None:
                continue
            self.busy += 1
            o = self.orders[r["order"]]
            if r["route"]:
                a,b = r["node"],r["route"][0]
                advance = min(cost(a,b)-r["progress"], .55 if "Monsoon" in self.active else 1)
                if o["status"]=="InTransit":
                    travelled = advance/cost(a,b)*ROADS[a,b]["km"]
                    o["road_km"] += travelled
                    corridor = f"{a}-{b}"
                    o["corridors"][corridor] = o["corridors"].get(corridor,0) + travelled
                r["progress"] += advance
                if r["progress"] >= cost(r["node"],r["route"][0]):
                    r["node"], r["progress"] = r["route"].pop(0), 0
                    self.emit("rider_position_updated",rider_id=r["id"],node=r["node"])
            if not r["route"]:
                if o["status"] == "Assigned":
                    self.transition(o,"PickedUp","order_picked_up")
                    self.transition(o,"InTransit","order_in_transit")
                    r["route"] = route(self.network(r["node"])[1],r["node"],o["dest"])
                else:
                    self.transition(o,"Delivered","order_delivered")
                    r["order"] = None
        delivered = [o for o in self.orders.values() if o["status"]=="Delivered"]
        durations = [o["times"]["Delivered"]-o["created"] for o in delivered]
        demand = Counter(o["zone"] for o in self.orders.values() if o["created"]>self.minute-60)
        self.history.append(dict(minute=self.minute,active=len(self.orders)-len(delivered), delivered=len(delivered),
            available=sum(r["order"] is None and not r["offline"] for r in self.riders),
            average=round(sum(durations)/len(durations),1) if durations else None,
            ontime=round(100*sum(o["times"]["Delivered"]<=o["due"] for o in delivered)/len(delivered)) if delivered else None,
            delayed=sum(o["status"]!="Delivered" and self.minute>o["due"] for o in self.orders.values()),
            utilization=round(100*self.busy/max(1,self.online)), zones=[demand[i] for i in range(len(NODES))]))
