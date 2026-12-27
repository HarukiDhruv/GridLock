import asyncio
import time
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from geography import CLOSURES
from engine import City, MERCHANTS, ZONES
import storage

class Config(BaseModel):
    seed: int = 42
    riders: int = Field(20, ge=1, le=100)
    limit: int = Field(500, ge=1, le=500)

class Scenario(BaseModel):
    name: Literal["Baseline","Dinner rush","Road closure","Rider shortage","Monsoon"]

class Speed(BaseModel):
    speed: Literal[1,2,4,5] = 1

runs = {}

class Run:
    def __init__(self, config):
        self.id = uuid4().hex
        self.city = City(config.seed,config.riders,config.limit)
        self.baseline = City(config.seed,config.riders,config.limit)
        self.running, self.speed, self.changed = True, 1, 0
        self.next_tick = time.monotonic()
        self.last_commit = self.next_tick
        self.event_rate = 0.0
        self.error = None
        self.config = config.model_dump()
        self.inputs = []
        self.replay_inputs = []
        self.replay_end = None
        for _ in range(180):
            self.city.tick()
            self.baseline.tick()
        self.baseline.pending.clear()
        self.commit(0)

    def advance(self):
        self.city.tick()
        self.baseline.tick()
        self.baseline.pending.clear()
        for entry in self.replay_inputs:
            if entry["minute"] == self.city.minute:
                self.city.scenario(entry["name"])
                self.inputs.append(entry)
        if self.city.minute == self.replay_end:
            self.running = False

    def snapshot(self):
        c = self.city
        return dict(geography="guwahati-v1",config=self.config,inputs=self.inputs,blocked=list(CLOSURES.get(c.closed,())),id=self.id,seed=c.seed,minute=c.minute,running=self.running,speed=self.speed,
                    error=self.error,event_rate=self.event_rate if self.running else 0,metrics=c.history[-1],baseline=self.baseline.history[-1],trend=c.history[-60:],
                    riders=c.riders,orders=list(c.orders.values()),events=[dict(e,run_id=self.id) for e in c.feed],
                    closed=c.closed,active=c.active,zones=ZONES,merchants=MERCHANTS)

    def commit(self, start):
        now = time.monotonic()
        if self.city.pending:
            self.event_rate = round(len(self.city.pending) / max(.001, now-self.last_commit), 1)
        self.last_commit = now
        storage.save(self.id,self.snapshot(),self.city.pending,self.city.history[start:])
        self.city.pending.clear()
        self.changed += 1

async def clock():
    while True:
        await asyncio.sleep(.1)
        for r in list(runs.values()):
            if r.running and time.monotonic() >= r.next_tick:
                r.advance()
                r.next_tick = time.monotonic()+1/r.speed
                if r.city.history[-1]["delivered"] == r.city.limit:
                    r.running = False
                try:
                    r.commit(-1)
                except Exception:
                    r.running = False
                    r.changed += 1
                    r.error = 'Storage unavailable. Resume to retry saving this run.'
                    logging.exception('Failed to persist run %s', r.id)

@asynccontextmanager
async def lifespan(app):
    storage.init()
    task = asyncio.create_task(clock())
    yield
    task.cancel()

app = FastAPI(title="Gridlock", lifespan=lifespan)

def live(id):
    if id not in runs:
        raise HTTPException(404,"Live run unavailable")
    return runs[id]

@app.post("/api/runs")
async def create(config: Config):
    r = Run(config)
    runs[r.id] = r
    return r.snapshot()

@app.get("/api/runs")
async def history():
    return storage.summaries()

@app.post("/api/runs/{id}/replay")
async def replay(id: str, minute: int = 180):
    source = await state(id)
    if source.get("geography") != "guwahati-v1":
        raise HTTPException(409,"Historical run uses the previous city model")
    if not 180 <= minute <= source["minute"]:
        raise HTTPException(422,"Minute outside the recorded run")
    r = Run(Config(**source["config"]))
    r.replay_inputs = source["inputs"].copy()
    r.replay_end = source["minute"]
    for entry in r.replay_inputs:
        if entry["minute"] == 180:
            r.city.scenario(entry["name"])
            r.inputs.append(entry)
    while r.city.minute < minute:
        r.advance()
    r.commit(0)
    runs[r.id] = r
    return r.snapshot()

@app.get("/api/runs/{id}/state")
async def state(id: str):
    s = runs[id].snapshot() if id in runs else storage.read(id)
    if not s:
        raise HTTPException(404)
    if id not in runs:
        s["running"] = False
        s["archived"] = True
    return s

@app.get("/api/runs/{id}/metrics")
async def metrics(id: str):
    await state(id)
    return storage.read(id,True)

@app.get("/api/runs/{id}/orders")
async def orders(id: str):
    return (await state(id))["orders"]

@app.post("/api/runs/{id}/scenarios")
async def scenario(id: str, body: Scenario):
    r = live(id)
    r.replay_inputs = []
    r.replay_end = None
    r.inputs.append(dict(minute=r.city.minute,name=body.name))
    r.city.scenario(body.name)
    r.commit(len(r.city.history))
    return r.snapshot()

@app.post("/api/runs/{id}/speed")
async def speed(id: str, body: Speed):
    r = live(id)
    r.speed = body.speed
    r.commit(-1)
    return r.snapshot()

@app.post("/api/runs/{id}/{action}")
async def control(id: str, action: Literal["start","pause"]):
    r = live(id)
    if r.error:
        r.commit(-1)
        r.error = None
    r.running = action == "start"
    r.next_tick = time.monotonic()+1/r.speed
    r.commit(-1)
    return r.snapshot()

@app.websocket("/ws/runs/{id}")
async def updates(ws: WebSocket,id: str):
    await ws.accept()
    if id not in runs:
        await ws.close(1008)
        return
    r, last = live(id), -1
    try:
        while True:
            if last != r.changed:
                await ws.send_json(r.snapshot())
                last = r.changed
            try:
                await asyncio.wait_for(ws.receive_text(), .15)
            except asyncio.TimeoutError:
                pass
    except WebSocketDisconnect:
        pass

app.mount("/",StaticFiles(directory=Path(__file__).parent/"web",html=True))
