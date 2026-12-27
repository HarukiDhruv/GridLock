# GRIDLOCK

A local urban logistics simulator on the real road geography of Guwahati, Assam. The live simulation starts automatically at **19:00 IST**, following three simulated hours of seeded activity. It starts with 20 riders, eight synthetic merchant or warehouse locations, 12 operating points and a cap of 500 orders.

**Geography and simulation.** Streets, water, buildings and cached driving routes come from OpenStreetMap-based sources. Facility identities, vehicles, orders, congestion, incidents, ETAs and service levels are simulated. The road model covers a fixed set of Guwahati corridors. It supports dispatch between those operating points.

[Live Simulation](https://gridlock-yjbo.onrender.com/) · [Network Analytics](https://gridlock-yjbo.onrender.com/analytics.html) · [Recorded demo](docs/gridlock-demo.webm)

## Inside the dispatch room

**Guwahati is hungry. The flyover is closed. Dispatch has opinions.**

![Live map with rider routes and the operations feed](docs/live-simulation.png)

Close a road, follow a rider’s detour, then open Analytics to see what it cost the fleet. The map follows real daylight while the delivery clock races ahead.

![Network Analytics with throughput, delivery SLA, and corridor efficiency](docs/network-analytics.png)

### Thirty minutes in the dispatch room

Completed deliveries in the first 30 simulated minutes after each scenario starts. Each run starts at 19:00 IST with seed 42 and 20 riders. Each block is one completed delivery.

| Scenario | Completed deliveries | Overdue at end |
| --- | --- | ---: |
| Baseline | `█████████████████████` **21** | 0 |
| Dinner rush | `█████████████████████████` **25** | 0 |
| Road closure | `█████████████████` **17** | 0 |
| Rider shortage | `██████████████████` **18** | 0 |
| Monsoon | `████████████` **12** | 2 |

In this seeded run, the monsoon cost nine deliveries against baseline and left two orders overdue.

```mermaid
flowchart LR
    A[Scenario controls] --> B[Python dispatch engine]
    C[Cached Guwahati roads] --> B
    B --> D[FastAPI WebSocket]
    D --> E[MapLibre live map]
    D --> F[Network analytics]
    B --> G[SQLite or PostgreSQL]
    G --> H[Run history and replay]
```

## Run locally

Use Python 3.11 or newer. The compiled frontend, fonts, routing graph and city tiles ship in the workspace. A browser with WebGL2 support can display the interactive map. The operations feed and analytics can run independently of map rendering.

```powershell
py -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python -m uvicorn app:app --host 127.0.0.1 --port 8018
```

This command uses SQLite by default. To use PostgreSQL, supply a writable database connection in a local file named `.env` and append `--env-file .env` to the Uvicorn command.

```dotenv
DATABASE_URL=postgresql://USERNAME:PASSWORD@127.0.0.1:5432/DATABASE
```

The current Windows workspace has its own PostgreSQL cluster on port 55432 and a local credential file. After a shutdown, start the cluster if needed:

```powershell
& 'C:/Program Files/PostgreSQL/19/bin/pg_ctl' -D .pgdata -l .pgdata/server.log -o '-h 127.0.0.1 -p 55432' start
.venv/Scripts/python -m uvicorn app:app --host 127.0.0.1 --port 8018 --env-file .env
```

Use one API worker. The live clock is process-local. Saved orders, metrics and snapshots remain available after a restart.

## Operate the simulator

- The city clock advances while you inspect orders or view analytics. The bottom dock shows completed deliveries against the order cap. Choose 1×, 2× or 5×. At 1×, one real second schedules one simulated minute. Reset creates a new run with the same configuration.
- Select a scooter, merchant, delivery marker or feed row to inspect it. Assigned orders show remaining delivery distance and an ETA including the pickup leg. Orange routes show fleet activity. The brighter route follows the selected rider.
- Use Paths, Traffic, Nodes and Labels to control visibility. The traffic overlay marks closed corridors and corridors currently shared by at least three simulated riders. City, River and Flyover change the camera.
- Under Layers, Auto lighting follows the real date and sunlight in Guwahati using an offline solar calculation. Dawn and dusk gradually blend the map colors and fade simulated lights along streets, at junctions and on selected buildings. Day and Night preview either view. The Guwahati readout shows local time and daylight phase. The header’s Sim time follows the logistics run.
- Scenario buttons select the operating condition. Disruptions last 30 simulated minutes. Selecting Baseline clears the disruption. Busy riders finish their order before going offline during a shortage.
- Network Analytics compares the current run with an undisrupted twin using the same configuration and clock. Historical Simulation Runs lists the 40 most recently updated geographical runs. Replay opens a separate run that follows the recorded seed, configuration and timed scenario changes until the last recorded minute. Earlier grid-based archives are accessible through their original state and metrics URLs.

| Condition | Effect on the engine |
| --- | --- |
| Baseline | Normal arrivals and OSRM corridor travel times |
| Dinner rush | One or two additional arrivals per simulated minute until the cap |
| Road closure | Blocks a physical road segment and every cached corridor containing it. Recomputes affected paths. A rider already traversing a corridor finishes it before taking the revised route. |
| Monsoon | Advances riders at 55% of normal road progress |
| Rider shortage | Removes even-numbered riders from dispatch as they become idle |

## Architecture

The FastAPI API, WebSocket publisher, deterministic city clock, PostgreSQL/SQLite adapter and event pipeline remain the backend. The engine uses Dijkstra over 32 directed, OSRM-routed corridors. Each corridor has road geometry, distance and a base driving time. Dispatch chooses an available rider by road travel time. Closures are restricted to segments with connected alternatives. One simulation step updates order transitions, rider progress and KPI aggregates.

Each commit saves the latest state, changed order summaries, uniquely indexed events, minute metrics and a compact historical-run summary in one transaction. Replay uses the recorded operator inputs. Route efficiency divides straight-line pickup-to-drop-off distance by the actual simulated road distance travelled during delivery. The corridor panel uses those corridors' endpoint and road lengths, ranked by completed deliveries' distance travelled there. Hourly throughput counts deliveries by completion hour. The newest bucket covers elapsed minutes in the current hour.

MapLibre renders the cached vector tiles and batched GeoJSON overlays. Turf interpolates movement on the current road segment using a precomputed cumulative-distance index. The client caps moving-marker updates at 20 Hz and stops interpolation when the run ends. Tiles and routes are served locally, so the simulation makes no external routing or map-service requests. Missing tile detail leaves the cached route overlays and operations feed available.

The shared shell, live HUD, drawer and analytics cards originate from the supplied [Stitch design system](docs/stitch/gridlock_design_system.md) and its two exported screens. The frontend uses their Alata, Instrument Sans and Source Code Pro typography. Reference exports are under `docs/stitch/`. Screenshots are [Live Simulation](docs/live-simulation.png) and [Network Analytics](docs/network-analytics.png).

## Frontend development

Use Node.js 22.12+ or Node.js 24. The HTML pages are in `web/`. Map rendering, controls and analytics are in `map.js`, `ui.js` and `analytics.js`. Build after frontend edits:

```powershell
npm.cmd ci
npm.cmd run build
```

Tailwind compiles the exported Stitch tokens. Vite bundles MapLibre GL JS, Turf's along and distance modules and the local fonts. FastAPI serves the resulting files under `web/vendor/`. Backend endpoints and request shapes are documented in the [local interactive API reference](http://127.0.0.1:8018/docs).

## Data sources and refresh

- The local OpenFreeMap area covers 91.69–91.86°E and 26.10–26.23°N at zoom levels 11–14. MapLibre overzooms tiles for closer inspection. The bounded offline cache uses an identifying user agent and at most three simultaneous requests. [OpenFreeMap terms](https://openfreemap.org/tos/)
- Map data and the derived road database are © OpenStreetMap contributors, available under the ODbL. The on-map attribution links to OpenFreeMap, OpenMapTiles and OpenStreetMap. The underlying tile and road files are available under `web/data/`. [OpenStreetMap copyright](https://www.openstreetmap.org/copyright) · [OpenMapTiles](https://openmaptiles.org/)
- Road geometry and driving durations were calculated by OSRM through the FOSSGIS routing service. The refresh script sends a single multi-waypoint driving request. Set `OSRM_URL` to use a compatible self-hosted routing instance. [Routing service information](https://routing.openstreetmap.de/about.html)

The checked-in cache is sufficient for normal operation. To refresh the fixtures explicitly, run the following before starting a new simulation session. Keep the road fixture with archived runs when reproducing an experiment across data updates.

```powershell
.venv/Scripts/python tools/refresh_roads.py
.venv/Scripts/python tools/cache_tiles.py
```

The tile script fills missing files in the local cache. Existing tiles are reused.

## Verification

```powershell
.venv/Scripts/python -m unittest -v
.venv/Scripts/python benchmark.py
```

The suite covers seeded replay, valid order transitions, exclusive assignments, all closure alternatives, monsoon slowdown, demand and supply changes, persistence, scenario expiry and duplicate event insertion. The benchmark measures a local 100-rider run to 500 completed deliveries, including one database transaction per minute. It writes a separate benchmark run to the configured database.
