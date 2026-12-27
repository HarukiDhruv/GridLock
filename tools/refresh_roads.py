"""Refresh the local Guwahati corridor fixture from OSRM driving instructions."""
import json
import os
import time
from pathlib import Path
from urllib.request import Request, urlopen

STOPS = [
 ("Fancy Bazaar",91.7406,26.1825),("Pan Bazaar",91.7488,26.1850),
 ("Uzan Bazaar",91.7597,26.1892),("Silpukhuri",91.7668,26.1833),
 ("Chandmari",91.7811,26.1811),("Zoo Road",91.7814,26.1618),
 ("Ganeshguri",91.7881,26.1478),("Dispur",91.7939,26.1410),
 ("Six Mile",91.8206,26.1308),("Beltola",91.7983,26.1245),
 ("Bhangagarh",91.7719,26.1615),("Paltan Bazaar",91.7511,26.1766),
]
# Each consecutive pair is one directed corridor. Both tours return to their start.
TOUR = [0,1,2,3,4,5,6,7,8,9,7,6,10,11,0,11,1,3,10,5,4,3,2,1,0,10,6,9,8,7,5,3,11,0]
ROOT=Path(__file__).resolve().parents[1]
def fetch(url):
    with urlopen(Request(url,headers={"User-Agent":"GRIDLOCK-GuwahatiSimulator/1.0"}),timeout=120) as res:
        return json.load(res)

def build():
    coords=";".join(f"{STOPS[n][1]},{STOPS[n][2]}" for n in TOUR)
    base=os.getenv("OSRM_URL","https://routing.openstreetmap.de/routed-car")
    data=fetch(f"{base}/route/v1/driving/{coords}?steps=true&geometries=geojson&overview=false&continue_straight=false")
    if data["code"]!="Ok":
        raise ValueError(data["code"])
    nodes=[None]*len(STOPS)
    for n,w in zip(TOUR,data["waypoints"]):
        nodes[n]={"name":STOPS[n][0],"coord":w["location"]}
    edges={}
    for a,b,leg in zip(TOUR,TOUR[1:],data["routes"][0]["legs"]):
        coords=[]
        for step in leg["steps"]:
            for xy in step["geometry"]["coordinates"]:
                if not coords or xy!=coords[-1]:
                    coords.append(xy)
        edges[f"{a}-{b}"]=dict(a=a,b=b,km=leg["distance"]/1000,minutes=max(1,leg["duration"]/60),
                                geometry=coords,name=leg["summary"])
    result=dict(source=base,license="ODbL 1.0 · OpenStreetMap contributors",nodes=nodes,edges=list(edges.values()))
    (ROOT/"web/data/guwahati.json").write_text(json.dumps(result,separators=(",",":")),encoding="utf8")
    print(len(edges),"directed road corridors")
if __name__=="__main__":
    build()
