"""Download a bounded Guwahati vector tile area for offline display."""
import gzip,json,math
from pathlib import Path
from urllib.request import Request,urlopen
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parents[1]/"web/data"
BOUNDS=[91.69,26.10,91.86,26.23]
def fetch(url):
    with urlopen(Request(url,headers={"User-Agent":"GRIDLOCK-GuwahatiSimulator/1.0"}),timeout=45) as response:
        return response.read()
def tile(x,y,z):
    n=2**z
    return int((x+180)/360*n),int((1-math.asinh(math.tan(math.radians(y)))/math.pi)*n/2)
def main():
    template=json.loads(fetch("https://tiles.openfreemap.org/planet"))["tiles"][0]
    tasks=[]
    for z in range(11,15):
        left,bottom=tile(*BOUNDS[:2],z)
        right,top=tile(*BOUNDS[2:],z)
        tasks.extend((z,x,y) for x in range(left,right+1) for y in range(top,bottom+1))
    def download(task):
        z,x,y=task
        path=ROOT/f"tiles/{z}/{x}/{y}.pbf"
        if path.exists():return 0
        raw=fetch(template.format(z=z,x=x,y=y))
        data=gzip.decompress(raw) if raw[:2]==b"\x1f\x8b" else raw
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(data)
        return len(raw)
    with ThreadPoolExecutor(max_workers=3) as pool:
        print(len(tasks),"tiles;",sum(pool.map(download,tasks)),"bytes downloaded")
if __name__=="__main__":
    main()
