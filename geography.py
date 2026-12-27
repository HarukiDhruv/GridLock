"""Directed OSRM corridors and physical closure segments on the Guwahati network."""
import json
from math import asin, cos, radians, sin, sqrt
from pathlib import Path

DATA = json.loads((Path(__file__).parent/"web/data/guwahati.json").read_text(encoding="utf8"))
NODES = DATA["nodes"]
ZONES = [n["name"] for n in NODES]
ROADS = {(r["a"],r["b"]):r for r in DATA["edges"]}
MERCHANTS = (0,1,3,5,6,9,10,11)
NEIGHBORS = {a:[b for n,b in ROADS if n==a] for a in range(len(NODES))}

def direct_km(a,b):
    x,y = map(radians,NODES[a]["coord"])
    u,v = map(radians,NODES[b]["coord"])
    return 12742*asin(sqrt(sin((y-v)/2)**2 + cos(y)*cos(v)*sin((x-u)/2)**2))

def segments(geometry):
    return [tuple(sorted((tuple(a),tuple(b)))) for a,b in zip(geometry,geometry[1:])]

SEGMENTS={key:segments(r["geometry"]) for key,r in ROADS.items()}
CLOSURES={}
for key,segs in SEGMENTS.items():
    section=segs[len(segs)//2]
    blocked={k for k,ss in SEGMENTS.items() if section in ss}
    # Offer only closures for which every operating point remains reachable.
    def reachable(start):
        seen,queue={start},[start]
        while queue:
            a=queue.pop()
            for b in NEIGHBORS[a]:
                if b not in seen and (a,b) not in blocked:
                    seen.add(b)
                    queue.append(b)
        return len(seen)==len(NODES)
    if all(reachable(n) for n in NEIGHBORS):
        CLOSURES[key]=blocked
