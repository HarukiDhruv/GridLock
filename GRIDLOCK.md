# GRIDLOCK — Urban Logistics Intelligence

> A city that runs on data.

**Status:** Proposed project / MVP blueprint  
**Domain:** Data engineering, urban logistics, geospatial analytics, real-time simulation

## 1. Overview

GRIDLOCK is an interactive digital-twin simulation of Guwahati's delivery ecosystem. It models orders, restaurants, warehouses, delivery riders, traffic congestion and disruptions in a miniature city, while a real-time data pipeline processes operational events.

The objective is to understand how demand, supply, traffic and operational delays interact, then use data to improve dispatch and delivery performance.

This is an independent simulator, not a live integration with any delivery company. All initial orders, rider positions, traffic conditions and business metrics are synthetic.

## 2. Problem statement

Delivery networks face fluctuating demand, unpredictable preparation times, rider shortages, traffic congestion and road disruptions. Operational teams need timely visibility into where delays occur, which zones lack capacity, and how interventions affect service levels.

GRIDLOCK answers questions such as:

- Which zones have the most orders and the fewest available riders?
- Where are delays accumulating, and why?
- How does a surge or road closure affect delivery times?
- Can a different rider-allocation strategy improve outcomes?
- How do order volume and service levels change throughout the day?

## 3. Product experience

The main interface is a clean, miniature city inspired by Guwahati, with simplified road networks, buildings, restaurants, warehouses, trees and animated delivery scooters. Use an original visual style with muted colors, readable typography and restrained animation.

### Live city map

- Animated riders moving along road routes.
- Restaurants, customer destinations and delivery hubs.
- Zone-level demand and rider availability.
- Color-coded congestion on road segments.
- Order status and rider details available on selection.
- Toggleable layers for congestion, delays and demand.

### Operations dashboard

| Metric | Meaning |
| --- | --- |
| Active orders | Non-terminal orders currently in the system |
| Available riders | Riders eligible for dispatch |
| Average delivery time | Mean elapsed time from order creation to delivery |
| On-time delivery rate | Delivered orders meeting the promised ETA / delivered orders |
| Delayed orders | Active orders beyond their promised ETA |
| Rider utilization | Busy rider time / total online rider time |
| Orders by zone and hour | Demand distribution over geography and time |
| Event throughput | Number of events processed per second |

Metrics show the simulation clock and selected scope. No sample values should be presented as real-world measurements.

### Scenario controls

| Scenario | Simulation behavior |
| --- | --- |
| Dinner rush | Order-arrival rate increases |
| Road closure | An edge becomes unavailable; affected routes are recomputed |
| Rider shortage | Some riders go offline |

The simulation starts automatically. Operators can reset it, change its speed, inject a scenario, and compare baseline and scenario results. A seeded simulation should be reproducible for a given configuration.

## 4. System architecture

```mermaid
flowchart TD
    A[City and event simulator] --> B[Event ingestion]
    B --> C[Validation and event processing]
    C --> D[(PostgreSQL and PostGIS)]
    C --> E[Metric aggregation]
    E --> D
    D --> F[FastAPI]
    F --> G[WebSocket event and state updates]
    F --> H[Historical analytics API]
    G --> I[Interactive city map]
    H --> J[Operations dashboard]
    K[Scenario controls] --> F
    F --> A
```

### Data flow

1. A seeded simulation advances a city clock and emits events for orders, riders, restaurants and roads.
2. The ingestion layer receives events and assigns or validates unique event IDs.
3. The processing layer validates transitions, deduplicates events, and updates operational state.
4. PostgreSQL stores events and materialized operational entities; PostGIS handles spatial queries when enabled.
5. Aggregators calculate time-windowed business metrics.
6. FastAPI serves snapshots, history and scenario controls.
7. WebSockets push incremental updates to the map and dashboard.
8. Optional scheduled Airflow DAGs produce daily summaries, quality checks and historical rollups.

### Technology choices

| Layer | MVP | Scale-up |
| --- | --- | --- |
| Simulation | Python, seeded RNG | Configurable agent-based simulation |
| Event transport | In-process async queue | Apache Kafka |
| Processing | Python worker | Kafka consumers, independent workers |
| Storage | PostgreSQL | PostgreSQL + PostGIS; partitioned events |
| Backend | FastAPI | Separate ingestion and analytics services |
| Live delivery | WebSockets | WebSocket fan-out service |
| Frontend | React + Three.js or MapLibre, depending on city style | Optimized rendering and richer spatial layers |
| Jobs | Python scheduled scripts | Apache Airflow |
| Deployment | Local Python/Node dev environment; optional Docker Compose | Docker Compose and CI |

Start with the lightweight architecture; Kafka and Airflow are meaningful additions once the simulation and state transitions work. This avoids putting unnecessary load on a development laptop.

## 5. Simulation model

### Core entities

- **Zone:** ID, name, demand weight, geographic bounds.
- **Road node / edge:** coordinates, connectivity, base travel time, congestion multiplier, closure status.
- **Restaurant / hub:** location, capacity, preparation queue.
- **Customer:** synthetic location and order preferences.
- **Order:** creation time, promised ETA, pickup and drop-off, rider assignment, status.
- **Rider:** location, availability, route, capacity, current order.
- **Scenario:** type, start time, duration, severity, affected zones or edges.

### Order lifecycle

```mermaid
stateDiagram-v2
    [*] --> Created
    Created --> Preparing
    Preparing --> Ready
    Ready --> Assigned
    Assigned --> PickedUp
    PickedUp --> InTransit
    InTransit --> Delivered
    Created --> Cancelled
    Preparing --> Cancelled
    Ready --> Cancelled
    Assigned --> Cancelled
    Delivered --> [*]
    Cancelled --> [*]
```

For the first MVP, riders carry one order at a time. A delayed order is a derived condition, not a separate terminal state.

### Dispatch and routing

- Choose an available rider using nearest-pickup travel time.
- Use Dijkstra or A* on the simplified road graph.
- Adjust edge costs for congestion and exclude closed roads.
- Recompute routes when a relevant road becomes unavailable.
- Track waiting, preparation, pickup, travel and delivery durations separately.
- Compare nearest-rider dispatch against zone-aware allocation in a later experiment.

## 6. Event contract

Every event includes a unique ID, simulation run ID, type, simulation timestamp, schema version and payload.

```json
{
  "event_id": "evt_0001042",
  "run_id": "run_demo_001",
  "schema_version": 1,
  "event_type": "delivery_delayed",
  "occurred_at": "2027-01-01T13:30:00Z",
  "payload": {
    "order_id": "ORD-1042",
    "rider_id": "R-021",
    "zone_id": "zone_gs_road",
    "delay_minutes": 12,
    "reason": "traffic_congestion"
  }
}
```

Suggested event types:

- order_created, preparation_started, order_ready
- rider_assigned, rider_position_updated, order_picked_up
- order_delivered, order_cancelled, delivery_delayed
- rider_online, rider_offline
- congestion_changed, road_closed, road_reopened
- scenario_started, scenario_ended

Timestamps in the example are illustrative. Store simulation time in UTC and display the local time in Asia/Kolkata.

## 7. Database design

| Table | Purpose |
| --- | --- |
| simulation_runs | Seed, configuration and lifecycle of each run |
| zones | City operating areas |
| road_nodes | Geographic graph vertices |
| road_edges | Connections and travel costs |
| merchants | Restaurants and warehouses |
| riders | Current rider state |
| orders | Current order state and timestamps |
| events | Append-only operational event log |
| scenarios | Disruption history |
| metrics_minute | Time-windowed KPI aggregates |

Use foreign keys, unique event IDs, constraints on statuses and nonnegative durations, and indexes on run ID, timestamps, zone and order ID. When PostGIS is enabled, use spatial indexes for location-based queries.

Maintain run isolation and idempotent processing so repeated events do not inflate totals. Retain raw events to support replay and auditing.

## 8. API outline

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | /api/runs | Create a simulation run |
| POST | /api/runs/{id}/start | Start or resume |
| POST | /api/runs/{id}/pause | Pause |
| POST | /api/runs/{id}/scenarios | Inject a scenario |
| GET | /api/runs/{id}/state | Fetch current map snapshot |
| GET | /api/runs/{id}/metrics | Fetch KPI time series |
| GET | /api/runs/{id}/orders | Retrieve order details |
| WS | /ws/runs/{id} | Stream state changes and events |

Reconnect clients using a fresh snapshot followed by incremental updates; avoid persisting each animation frame as a database event.

## 9. MVP acceptance criteria

- A simplified Guwahati-inspired city displays at least three operating zones.
- Riders travel along roads rather than teleporting.
- Synthetic orders progress through valid lifecycle transitions.
- The map and KPI dashboard update as the simulation runs.
- The simulation advances automatically, reports delivery progress and can be reset.
- Dinner rush, road closure and rider shortage each affect simulation behavior as described in the scenario controls.
- Events and order summaries persist in PostgreSQL.
- Duplicate event IDs do not cause duplicate orders or inflated KPIs.
- A fixed seed produces repeatable simulation outcomes for the same inputs.
- The project includes installation instructions, demo data, tests and a short demonstration.
- A load-test target of 100 concurrent simulated riders and 500 orders per run is proposed for the MVP; actual throughput must be measured rather than claimed.

## 10. Development roadmap

### Phase 1 — City and simulator

- [ ] Create the road network, zones and original miniature-city design.
- [ ] Build a seeded order generator and simulation clock.
- [ ] Implement rider assignment and routing.
- [ ] Animate rider positions and order markers.
- [ ] Add simulation controls.

### Phase 2 — Data platform

- [ ] Create the PostgreSQL schema and migrations.
- [ ] Define the event contract and validation rules.
- [ ] Implement ingestion, deduplication and state processing.
- [ ] Build FastAPI endpoints and WebSocket updates.
- [ ] Implement core KPIs and history.

### Phase 3 — Operational intelligence

- [ ] Implement traffic and congestion layers.
- [ ] Add dinner rush, road closure and rider shortage scenarios.
- [ ] Add alerts and zone-level metrics.
- [ ] Compare baseline and disrupted runs.
- [ ] Measure performance and add tests.

### Phase 4 — Advanced data engineering

- [ ] Introduce Kafka topics and independent consumers.
- [ ] Add Airflow for scheduled historical aggregations and quality checks.
- [ ] Implement dead-letter handling and retry policies.
- [ ] Add pipeline observability and CI.
- [ ] Evaluate demand forecasting and zone-aware dispatch using reproducible experiments.

## 11. Proposed repository structure

```text
gridlock/
  README.md
  docs/
    architecture.md
    event-contract.md
  simulator/
    engine.py
    routing.py
    dispatch.py
    scenarios.py
    models.py
  backend/
    app/
      main.py
      api/
      services/
      repositories/
      schemas/
  data/
    migrations/
    seed/
  frontend/
    src/
      components/
      city/
      dashboard/
      api/
  pipelines/
    consumers/
    dags/
  tests/
  docker-compose.yml
  .env.example
```

Create directories as their corresponding phases begin; the structure is a proposed target rather than an existing implementation.

## 12. Testing and data quality

- Unit tests for order transitions, routing, ETA calculation and dispatch.
- Integration tests for event ingestion, persistence and deduplication.
- Validate that delivered orders never exceed created orders within a run.
- Check nonnegative durations, valid rider assignments and valid road references.
- Verify that closed roads are excluded from new routes.
- Test reconnecting dashboard clients and refreshing state.
- Benchmark event throughput, processing latency and frontend rendering performance.

## 13. Scope and limitations

- The initial city is stylized and synthetic, not a survey-accurate map.
- No proprietary delivery-provider data, customer addresses or live rider tracking.
- External map or weather data may be integrated later subject to licensing, availability and attribution.
- Simulated results cannot establish real-world delivery performance or traffic conditions.
- Forecasting and dispatch improvements must be evaluated against a defined synthetic baseline.
- Technology choices and numerical load targets are proposed and may change after profiling.

## 14. Portfolio deliverables

- Public GitHub repository with clear setup instructions.
- Architecture diagram and documented event contract.
- Interactive demonstration with baseline versus disruption comparison.
- Automated tests and measured throughput.
- Short demo video and a technical write-up explaining the data pipeline, design trade-offs and lessons learned.

## 15. Future vision

Extend the same event-driven architecture to e-commerce fulfillment, warehouse operations, municipal infrastructure and emergency logistics simulations.

**GRIDLOCK — A city that runs on data.**

