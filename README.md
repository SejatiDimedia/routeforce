# RouteForce Precision Distribution: Route-to-Market & Field Sales Automation

![Go Version](https://img.shields.io/badge/Go-1.25-00ADD8?style=flat-square&logo=go)
![Framework](https://img.shields.io/badge/HTTP%20Adapter-Go%20Fiber%20v2-00ADD8?style=flat-square)
![React Version](https://img.shields.io/badge/React-18.3-61DAFB?style=flat-square&logo=react)
![PostgreSQL](https://img.shields.io/badge/Relational%20Store-PostgreSQL%2016-4169E1?style=flat-square&logo=postgresql)
![MongoDB](https://img.shields.io/badge/Read%20Model-MongoDB%207-47A248?style=flat-square&logo=mongodb)
![Redis](https://img.shields.io/badge/Distributed%20Lock-Redis%207-DC382D?style=flat-square&logo=redis)
![RabbitMQ](https://img.shields.io/badge/Event%20Broker-RabbitMQ%203.13-FF6600?style=flat-square&logo=rabbitmq)
![OpenTelemetry](https://img.shields.io/badge/Observability-OpenTelemetry%20%2B%20Jaeger-F5A800?style=flat-square)
![License](https://img.shields.io/badge/License-Proprietary-gray?style=flat-square)

RouteForce is an enterprise-grade Sales Force Automation (SFA) and Route-to-Market distribution platform designed for FMCG manufacturers, principals, and national distributors. It bridges offline field execution (mom-and-pop outlet check-ins, intermittent mobile network connectivity, geofence audit compliance) with central headquarters operations (real-time warehouse stock reservations, credit risk evaluation, and territory analytics).

---

## 1. System Architecture

RouteForce is engineered with **Clean Hexagonal Architecture (Ports and Adapters)**, strictly decoupling core business rules from transport frameworks, database drivers, and message brokers.

```
                      +------------------------------------------+
                      |          Clients / Applications          |
                      |   Admin Dashboard Web  | Field Client PWA|
                      +------------+--------------------+--------+
                                   |                    |
                              (HTTP REST)          (HTTP REST)
                                   |                    |
                                   v                    v
                      +------------------------------------------+
                      |          Order Service (:8081)           |
                      |  - Go Fiber v2 FastHTTP Inbound Adapter  |
                      |  - JWT Bearer Authentication & RBAC      |
                      |  - Token Bucket IP Rate Limiter          |
                      |  - Stores, Territories, Visits, & Orders |
                      |  - Transactional Outbox Worker (Postgres)|
                      +---------+---------------------+----------+
                                |                     |
                   (gRPC :50052)|         (RabbitMQ)  |(gRPC :50053)
                                v                     v
          +---------------------------+   +----------------------------+
          | Inventory Service (:8082) |   |  AI Credit Risk (:50053)   |
          | - gRPC & HTTP Dual Inbound|   |  - Python gRPC Engine      |
          | - Redis Distributed Lock  |   |  - Store Credit Scoring    |
          | - Multi-Warehouse Stock   |   |  - Rule-Based Risk Engine  |
          | - SSE Warehouse Events    |   +----------------------------+
          +---------------------------+                 |
                        |                               |
                        +---------------+---------------+
                                        |
                                        v
                      +---------------------------------+
                      |    Data & Observability Tier    |
                      | - PostgreSQL 16 (Relational DB) |
                      | - MongoDB 7 (CQRS Read Model)   |
                      | - Redis 7 (TTL Allocation Lock) |
                      | - RabbitMQ 3.13 (Domain Events) |
                      | - OpenTelemetry Collector/Jaeger|
                      +---------------------------------+
```

---

## 2. Technical Capabilities

### High-Throughput HTTP Inbound Adapter (Go Fiber v2)
The HTTP layer in `order-service` runs on Go Fiber v2, leveraging the zero-allocation `fasthttp` engine. Key infrastructure components include:
* Declarative route groups (`/api/v1/auth`, `/api/v1/orders`, `/api/v1/visits`, `/api/v1/stores`).
* Fiber native rate limiting middleware for global endpoints and strict login brute-force defenses.
* Structured OpenTelemetry middleware (`otelfiber`) injecting active Span IDs and Trace IDs into `X-Trace-Id` headers.
* Standardized error envelopes with appropriate HTTP status codes (200, 201, 207, 400, 401, 403, 404, 409, 422, 500).

### Offline-First Field Synchronization
Field sales representatives operate in areas with unpredictable cellular coverage. The offline engine provides:
* **Client-Side ULID Generation**: Primary keys generated locally before network dispatch to guarantee idempotent writes.
* **HTTP 207 Multi-Status Batch Sync**: Endpoint `/api/v1/sync/batch` processes batches of visits and orders atomically, returning granular per-record success or conflict statuses.
* **Geofence Audit Engine**: Computes Haversine distance between mobile device GPS check-in coordinates and registered store master coordinates, flagging radius breaches against configurable threshold values (default: 100m).

### Two-Phase Stock Reservation & Distributed Locks
Prevents overselling during concurrent order submissions:
* Two-phase stock reservation protocol across `order-service` and `inventory-service` over gRPC.
* Distributed locking implemented via Redis and Lua scripts to prevent race conditions during inventory allocation.
* Automatic TTL expiration (default: 30 minutes) releases unconfirmed reservation holds back to available warehouse balance.

### Transactional Outbox Pattern
Guarantees at-least-once message delivery between relational state mutations and asynchronous event publishing:
* Outbox records written within the same database transaction as the business entity state mutation.
* Background publisher daemon polls pending outbox records, dispatches payloads to RabbitMQ topic exchanges (`routeforce.events`), and marks events as processed upon confirmation.

### CQRS Read Model & Analytical Aggregations
* Relational PostgreSQL schema handles normalized transactional writes (orders, stores, staff, territories, audit trails).
* Denormalized MongoDB document collections (`product_catalog`, `sales_report_by_territory`) serve high-frequency catalog queries and monthly territory performance rollups.

---

## 3. Repository Structure

```
routeforce/
├── order-service/            # Go Fiber core service (Auth, Stores, Visits, Orders, Outbox)
│   ├── cmd/main.go           # Application entry point, dependency injection, and HTTP routes
│   ├── internal/
│   │   ├── domain/           # Core entities, value objects, domain repository interfaces
│   │   ├── application/      # Business use cases (CreateOrder, SyncBatch, RouteTracking)
│   │   └── adapter/          # Inbound (HTTP Fiber, gRPC) & Outbound (PostgreSQL, Mongo, RabbitMQ)
│   └── migrations/           # Database migration DDL scripts
├── inventory-service/        # Go inventory service (gRPC server, Redis locks, SSE alerts)
│   ├── cmd/main.go           # Server bootstrap and gRPC registration
│   └── internal/             # Hexagonal layers for stock allocations and warehouse balances
├── ai-service/               # Python gRPC microservice for credit risk evaluation
├── admin-dashboard/          # Vite + React 18 web console for supervisors and operations
├── field-client/             # Offline-first React PWA mobile interface for field sales reps
├── scripts/                  # Shell integration verification test harness (Phase 1 to Phase 7)
├── docs/                     # Product requirements and technical migration specifications
└── docker-compose.yml        # Orchestration definition for all 10 services and infrastructure
```

---

## 4. Default Credentials & Personas

The seed dataset configures the following default accounts for development and integration verification:

| Role | Email | Password | Territory Scope | Primary Responsibilities |
|---|---|---|---|---|
| **Area Supervisor** | `supervisor@routeforce.local` | `Password123!` | All Territories | Route audits, order approvals, territory reports |
| **Sales Rep (East)** | `sales@routeforce.local` | `Password123!` | Bandung Timur | Daily visits, outlet check-ins, field order taking |
| **Sales Rep (West)** | `sales.west@routeforce.local` | `Password123!` | Bandung Barat | Daily visits, outlet check-ins, field order taking |
| **Distributor Owner** | `owner@routeforce.local` | `Password123!` | Enterprise | Global executive dashboards and financial tracking |
| **Warehouse Staff** | `warehouse@routeforce.local` | `Password123!` | Central Warehouse | Inbound restock and fulfillment monitoring |

---

## 5. Security Architecture

1. **Credential Isolation**: Zero hardcoded secrets in repository code. All configurations are injected via `.env` with validation at startup.
2. **Cryptographic JWT Protection**: Minimum 256-bit high-entropy secret required. Services terminate immediately if `JWT_SECRET` is missing or insecure.
3. **Role-Based Access Control (RBAC)**: Strict role checks (`RoleAdmin`, `RoleSupervisor`, `RoleSalesRep`, `RoleWarehouse`) enforced at HTTP router level.
4. **Token Bucket Rate Limiting**:
   * Public login endpoint: 5 requests per 10 seconds per IP (anti-credential stuffing).
   * Global API endpoints: 100 requests per minute with burst handling.
5. **Port Isolation**: Database engines (PostgreSQL, MongoDB, Redis, RabbitMQ) are isolated inside Docker networks and only bound to `127.0.0.1` on the host machine.
6. **Containerized Production Frontends**: Multi-stage Docker builds serving static assets through Nginx with `X-Frame-Options`, `X-Content-Type-Options`, and `X-XSS-Protection` headers enabled.

---

## 6. Quick Start

### Prerequisites
* Docker Engine 24.0+ and Docker Compose v2.20+
* Go 1.25+ (for local development)
* Node.js 20+ and npm (for frontend development)

### Launch Full Infrastructure Stack
```bash
# 1. Clone repository and initialize environment configuration
git clone https://github.com/SejatiDimedia/routeforce.git
cd routeforce
cp .env.example .env

# 2. Start all containers (databases, services, message brokers, and UIs)
docker compose up -d --build

# 3. Verify container health status
docker compose ps
```

All 7 core containers should report `Up (healthy)` or `Up`.

### Service Port Map

| Component | Protocol | Local URL / Bind | Purpose |
|---|---|---|---|
| **Admin Dashboard** | HTTP | `http://localhost:3000` | Supervisor & Owner Operations Portal |
| **Field Client PWA** | HTTP | `http://localhost:3001` | Field Sales Rep Mobile Interface |
| **Order Service REST** | HTTP | `http://localhost:8081` | Core Sales & Outbox API (Go Fiber) |
| **Order Service gRPC** | gRPC | `127.0.0.1:50051` | Internal Order Inter-Service Protocol |
| **Inventory Service REST** | HTTP | `http://localhost:8082` | Stock Queries & SSE Events |
| **Inventory Service gRPC** | gRPC | `127.0.0.1:50052` | Stock Reservation Protocol |
| **AI Credit Risk gRPC** | gRPC | `127.0.0.1:50053` | Credit Scoring Protocol (Python) |
| **Jaeger Tracing UI** | HTTP | `http://localhost:16686` | Distributed Trace & Span Analysis |
| **RabbitMQ Management** | HTTP | `http://localhost:15672` | Message Broker Management (`guest`/`guest`) |

---

## 7. Testing & Quality Verification

### Automated Integration Test Suite
The repository includes automated shell integration suites validating all phases:

```bash
# Phase 1: Authentication, JWT tokens, and RBAC security guards
bash scripts/test_auth.sh

# Phase 2: Offline visit check-in, GPS validations, and checkout
bash scripts/test_visit.sh

# Phase 3: Product catalog, order creation, price snapshots, and cancellation
bash scripts/test_order_core.sh

# Phase 6: Offline batch sync and conflict resolution (HTTP 207)
bash scripts/test_offline_sync.sh

# Phase 6b: Admin dashboard React unit tests and order approval flow
bash scripts/test_admin_dashboard.sh

# Phase 7: MongoDB read model catalog and territory sales reporting
bash scripts/test_mongodb_reporting.sh
```

### Unit Tests
```bash
# Run unit tests in order-service
cd order-service && go test -v -race ./...

# Run unit tests in inventory-service
cd inventory-service && go test -v -race ./...

# Run frontend tests in admin-dashboard
cd admin-dashboard && npm test
```

### Health Probes
```bash
# Order Service Health (Go Fiber)
curl -s http://localhost:8081/healthz | jq .

# Inventory Service Health
curl -s http://localhost:8082/healthz | jq .
```

---

## 8. License

Proprietary. Copyright (c) RouteForce Engineering Team. All rights reserved.
