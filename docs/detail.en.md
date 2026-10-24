# Project Detail: RouteForce Distributed Systems Architecture

This technical document details the architectural decisions, concurrency controls, and verification testing on the RouteForce distribution platform. For business context and field operational background, refer to the Summary document.

## 1. Role & Scope

- **Role**: Fullstack & Systems Engineer, senior-level transactional systems portfolio project.
- **Team Structure**: Solo engineer (commit author: `SejatiDimedia`).
- **Duration**: Unspecified in repository raw material.
- **Implementation Scope**:
  - Architectural design for hexagonal boundaries, relational schemas, and document models.
  - Development of core transactional services (`order-service`) using Go Fiber v2.
  - Development of gRPC-based inventory services with Redis distributed locking (`inventory-service`).
  - Development of Python-based credit risk evaluation engine (`ai-service`) over gRPC.
  - Development of event-driven omnichannel notification service using NestJS and RabbitMQ (`notification-service`).
  - Implementation of offline sales client PWA (`field-client`) and supervisor/owner desktop portal (`admin-dashboard`).
  - Containerization orchestration via Docker Compose, OpenTelemetry/Jaeger tracing, and GitHub Actions CI pipelines.

## 2. Architecture

### System Component Diagram

```mermaid
graph TD
    subgraph Clients["Client Tier"]
        AdminWeb["Admin & Supervisor Portal<br/>(React 18 + Vite :3000)"]
        FieldPWA["Field Client PWA<br/>(React 18 + react-native-web :3001)"]
    end

    subgraph CoreServices["Microservices Tier"]
        OrderSvc["order-service (:8081 REST / :50051 gRPC)<br/>Go Fiber v2 | Hexagonal Architecture<br/>Auth, Store, Visit, Order, Outbox Worker"]
        InvSvc["inventory-service (:8082 REST / :50052 gRPC)<br/>Go gRPC | Redis Mutex | Stock Mutation"]
        AISvc["ai-service (:50053 gRPC)<br/>Python 3.11 | Credit Risk Scoring Engine"]
        NotifSvc["notification-service (:3002 HTTP)<br/>NestJS 10 + TypeScript | RabbitMQ Consumer"]
    end

    subgraph DataInfra["Data & Infrastructure Tier"]
        Postgres[("PostgreSQL 16<br/>Transactional Source of Truth<br/>(Orders, Visits, Outbox, Invoices)")]
        Mongo[("MongoDB 7<br/>CQRS Read Model<br/>(Product Catalog, Territory Reports)")]
        RedisCache[("Redis 7<br/>Distributed Mutex Locks<br/>TTL Stock Reservations")]
        Rabbit["RabbitMQ 3.13<br/>Topic Exchange: routeforce.events"]
        Jaeger["Jaeger Tracing<br/>OTLP Collector (:4317)"]
        Mailpit["Mailpit SMTP (:1025)<br/>Email Delivery Inbox"]
    end

    %% Client Interactions
    AdminWeb -->|HTTP REST| OrderSvc
    FieldPWA -->|HTTP REST / Batch Sync| OrderSvc

    %% Inter-service Sync Calls
    OrderSvc -->|gRPC Stock Reservation| InvSvc
    OrderSvc -->|gRPC Credit Scoring| AISvc

    %% Transactional Writes & Reads
    OrderSvc -->|ACID State & Outbox Write| Postgres
    InvSvc -->|Read/Write Stock Ledger| Postgres
    AISvc -->|Read Store Credit Profile| Postgres
    OrderSvc -->|Query Denormalized Catalog & Reports| Mongo

    %% Distributed Locks & Events
    InvSvc -->|SETNX Mutex & TTL Key| RedisCache
    OrderSvc -->|Poll & Publish Outbox Events| Rabbit
    Rabbit -->|routeforce.notifications| NotifSvc
    Rabbit -->|routeforce.invoice.generation| OrderSvc

    %% Outbound Notifications & Tracing
    NotifSvc -->|SMTP Port 1025| Mailpit
    OrderSvc -.->|OTel Tracing| Jaeger
    InvSvc -.->|OTel Tracing| Jaeger
    AISvc -.->|OTel Tracing| Jaeger
```

### Component Responsibilities

- **`order-service`**:
  - Enforces JWT authentication and Role-Based Access Control (Admin, Supervisor, Sales Rep, Warehouse).
  - Manages territory master data, outlet registries, field sales visits, and order transaction lifecycles.
  - Audits field visit check-ins using Haversine distance computations against registered outlet coordinates.
  - Ingests offline transaction payloads via `/api/v1/sync/batch` returning HTTP 207 Multi-Status responses.
  - Coordinates multi-tier approval governance workflows and maintains an append-only audit log.
  - Runs a background Transactional Outbox worker publishing domain events to RabbitMQ topic exchange `routeforce.events`.
  - Consumes `order.confirmed` events internally to render legal invoice and dispatch order PDFs asynchronously using `gofpdf`.
- **`inventory-service`**:
  - Isolates multi-warehouse inventory ledgers and stock mutation audit logs (`stock_mutation`).
  - Exposes gRPC endpoints for two-phase stock operations: `ReserveStock`, `ConfirmStock`, and `ReleaseStock`.
  - Prevents concurrent inventory allocation contention via Redis distributed mutex locks.
  - Streams real-time warehouse inventory updates through Server-Sent Events (SSE) on `/api/v1/warehouse/events`.
- **`ai-service`**:
  - Python 3.11 microservice servicing the `EvaluateCreditRisk` gRPC protocol.
  - Calculates credit risk scores (0–100), risk tiers (`LOW`, `MEDIUM`, `HIGH`), and approval decisions (`APPROVE`, `SUPERVISOR_APPROVAL_REQUIRED`, `FORCE_COD`) based on credit utilization ratios and invoice delinquency history.
- **`notification-service`**:
  - NestJS 10 microservice consuming the `routeforce.notifications` durable queue from RabbitMQ.
  - Dispatches business events (`order.created`, `order.confirmed`, `order.rejected`, `invoice.regenerate`, `credit_risk.high`) across communication channels.
  - Transmits official confirmation emails with invoice download links via SMTP (Nodemailer to Mailpit) along with simulated WhatsApp and Telegram Bot alerts.
- **`admin-dashboard`**:
  - Desktop web application built with React 18, Vite, and Leaflet for field route monitoring, geofence compliance auditing, tiered order approvals, and territory analytics.
- **`field-client`**:
  - Progressive Web App built with React 18 and `react-native-web` for field sales representatives, providing local offline storage, ULID generation, and connection status detection.

## 3. Technical Decisions & Challenges

### 3.1 HTTP Inbound Adapter Migration to Go Fiber v2
- **Problem**: The original implementation using standard library `net/http.ServeMux` required manual path segment parsing (`strings.Split`), boilerplate JSON decoding, and custom middleware wrappers for rate limiting and CORS (`docs/PRD_FIBER_MIGRATION.md`).
- **Decision**: Replaced the inbound HTTP adapter with Go Fiber v2 (`fasthttp`), utilizing declarative route groups (`/api/v1`), standard ecosystem middleware (`limiter`, `cors`, `recover`), and OpenTelemetry tracing (`otelfiber`).
- **Rationale & Trade-offs**: Hexagonal architecture isolated framework changes strictly within adapter packages without impacting Use Cases or Domain logic. The underlying `fasthttp` zero-allocation engine maximizes memory efficiency during high-concurrency sync traffic. Trade-off: Sacrificed native compatibility with standard Go `http.Handler` interfaces.
- **Evidence**: Implemented in `order-service/cmd/main.go` and `order-service/internal/adapter/inbound/http/`.

### 3.2 Concurrent Stock Allocation: Two-Phase Reservation & Redis Mutex
- **Problem**: Concurrent orders submitted by multiple field representatives competing for limited physical inventory risk race conditions and overselling if evaluated through uncoordinated database reads.
- **Decision**: Implemented a two-phase stock reservation protocol (`ReserveStock` -> `ConfirmStock`/`ReleaseStock`) protected by Redis distributed mutex locks using `SETNX` and token-validated Lua release scripts.
- **Rationale & Trade-offs**: Product IDs are sorted alphabetically (`sort.Slice`) prior to lock acquisition to prevent resource deadlocks across multi-item orders. A default lease expiration window (TTL) of 900 seconds (15 minutes) ensures unconfirmed holds revert back to available stock automatically. Trade-off: Introduces operational dependence on Redis; acquisition failures after 15 retries (40ms backoff) result in order rejection.
- **Evidence**: Implemented in `inventory-service/internal/application/reserve_stock.go` and `inventory-service/internal/adapter/outbound/redis/lock_manager.go`. Verified via k6 script `loadtest/stress_stock_race.js`.

### 3.3 Transactional Messaging: Outbox Pattern & RabbitMQ
- **Problem**: Prevent dual-write anomalies where transactional database records persist successfully but broker publishing fails due to transient network disruptions, causing event loss across microservices.
- **Decision**: Stored domain event payloads in the `outbox_event` table within the same PostgreSQL ACID database transaction as the order mutation. An asynchronous background worker polls pending events every 1 second and dispatches them to RabbitMQ topic exchange `routeforce.events`.
- **Rationale & Trade-offs**: Guarantees at-least-once message delivery without distributed two-phase commit overhead. Events exceeding 5 retry attempts are marked as failed. Trade-off: Introduces eventual consistency bounded by the 1-second polling interval, requiring downstream consumers to handle duplicate deliveries idempotently.
- **Evidence**: Implemented in `order-service/internal/application/outbox_publisher.go` and schema `000002_outbox_event.up.sql`.

### 3.4 Workload Segregation: CQRS Read Model in MongoDB
- **Problem**: Aggregating multi-territory sales reports and querying dynamic catalog metadata (packaging variants, active promotional rules) degrades transactional throughput on the primary PostgreSQL database.
- **Decision**: Adopted Command Query Responsibility Segregation (CQRS) by maintaining normalized transactional writes in PostgreSQL 16 while projecting read-optimized denormalized documents into MongoDB 7 (`product_catalog` and `sales_report_by_territory`).
- **Rationale & Trade-offs**: MongoDB document collections allow instantaneous catalog retrieval and territory reporting without resource-intensive relational joins. Trade-off: Requires asynchronous synchronization across datastores, accepting eventual consistency for analytical summaries.
- **Evidence**: Implemented in `order-service/internal/adapter/outbound/mongo/` and verified in `scripts/test_mongodb_reporting.sh`.

### 3.5 Offline Execution: Client-Side ULID & HTTP 207 Multi-Status Sync
- **Problem**: Field representatives operate in areas lacking internet access; order creation and check-in workflows cannot depend on server coordination for primary key assignment, and batch uploads must not fail atomically due to isolated item errors.
- **Decision**: Entity primary keys (`visit_id` and `order_id`) are generated client-side using 26-character Crockford Base32 ULIDs. Synchronized batches sent to `/api/v1/sync/batch` receive an HTTP 207 Multi-Status response.
- **Rationale & Trade-offs**: ULIDs ensure monotonic time-sortability and avoid primary key collisions without centralized coordination. HTTP 207 isolates successfully processed records (`synced_visits`, `synced_orders`) from conflicting records (`conflicts`), allowing clean items to commit while logging failed items for review. Trade-off: Requires local store-and-forward queue management and server-side conflict logging (`sync_conflict_log`).
- **Evidence**: Implemented in `field-client/src/lib/ulid.js`, `order-service/internal/domain/order.go` (`GenerateULID`), and `order-service/internal/application/sync_batch.go`.

### 3.6 Polyglot Architecture: Store Credit Risk Evaluation via Python gRPC
- **Problem**: Evaluating store financial health involves analyzing payment delinquency ratios and past-due durations, logic best maintained within Python data tooling but requiring sub-second execution within Go order workflows.
- **Decision**: Engineered a dedicated Python 3.11 microservice (`ai-service`) communicating with `order-service` via binary gRPC contracts (`ai_service.proto` on port 50053).
- **Rationale & Trade-offs**: Protobuf schemas enforce strict contract typing and low serialization latency across polyglot boundaries. Trade-off: Increases container deployment and maintenance complexity across Go, Python, and Node.js runtimes.
- **Evidence**: Implemented in `ai-service/src/server.py`, `order-service/internal/adapter/outbound/ai/ai_client.go`, and verified in `ai-service/tests/test_risk_scorer.py`.

### 3.7 Procurement Governance: Multi-Tier Approval & Immutable Audit Trail
- **Problem**: High-value orders and accounts with elevated credit risk expose distributors to bad debt and fraud if approved unilaterally without two-eye operational controls.
- **Decision**: Enforced a three-tier governance matrix:
  - **Tier 0 (Auto-Approve)**: Orders < IDR 10,000,000 with low AI credit risk confirm automatically.
  - **Tier 1 (Supervisor Review)**: Orders between IDR 10,000,000 and IDR 50,000,000 or medium risk require single Area Supervisor sign-off.
  - **Tier 2 (Owner Escalation)**: Orders > IDR 50,000,000 or high risk require two-step escalation (Supervisor Endorsement -> Final Distributor Owner Sign-Off).
  All approval transitions, rejections (requiring mandatory reasons), and escalations append immutable records to `order_audit_trail`.
- **Rationale & Trade-offs**: Ensures enterprise procurement audit compliance and fraud resistance. Trade-off: Introduces manual review latency for high-value orders awaiting executive authorization.
- **Evidence**: Implemented in `order-service/internal/domain/order.go` (`DetermineApprovalTier`, `Approve`, `Reject`), use case `approve_order.go`, and schema `000001_init_schema.up.sql`.

## 4. Testing & Observability

### Concurrency & Load Verification (k6)
- **Stock Race Contention Test (`stress_stock_race.js`)**:
  - Scenario: 100 concurrent Virtual Users (VUs) execute simultaneous orders against an inventory balance of exactly 10 units.
  - Configured Thresholds:
    - `race_success_orders`: exactly 10 orders succeed (HTTP 201).
    - `race_insufficient_stock_orders`: exactly 90 orders rejected with HTTP 422 (*insufficient stock*).
    - `race_unexpected_errors`: exactly 0 unexpected errors.
- **Batch Sync Surge Load Test (`stress_sync_batch.js`)**:
  - Scenario: Stepped load ramping to 40 concurrent VUs submitting batch visit and order payloads.
  - Configured SLA Thresholds: Latency p95 < 800ms, p99 < 1500ms, with a batch sync success rate > 98%.
- **Order Creation Load Test (`stress_create_order.js`)**:
  - Scenario: Stepped concurrency scaling to 50 concurrent VUs.
  - Configured SLA Thresholds: Latency p95 < 600ms, p99 < 1200ms, with an order success rate > 98%.

### Unit & Integration Verification Suites
- **Go Microservices**: Arrange-Act-Assert (AAA) unit tests isolate mock repositories covering domain validation, price snapshot immutability, stock lease expirations, tiered approvals, and batch sync resolution. All test suites in `order-service` and `inventory-service` pass cleanly.
- **Python Service**: Pytest suite in `ai-service/tests/test_risk_scorer.py` evaluates scoring outputs across low-risk, medium-risk, high-risk past-due accounts, and zero-credit-limit profiles.
- **Frontend Suites**: Node.js test runner in `admin-dashboard` (`test/dashboard.test.js`) verifies KPI aggregation and high-value order filtering; `field-client` (`test/sync.test.js`) verifies 26-character lexicographical ULID generation and offline store-and-forward queuing.
- **Automated Shell Integration Harness**: 9 automated end-to-end integration test scripts in `scripts/`: `test_auth.sh`, `test_visit.sh`, `test_order_core.sh`, `test_inventory_reservation.sh`, `test_outbox_events.sh`, `test_offline_sync.sh`, `test_mongodb_reporting.sh`, `test_invoice_async.sh`, and `test_admin_dashboard.sh`.

### Distributed Tracing & Telemetry
- **OpenTelemetry SDK**: Instrumented across microservices (`order-service` via `otelfiber` and `otelgrpc`; `inventory-service` via `otelgrpc` and Redis spans; `ai-service` via `opentelemetry-instrumentation-grpc`).
- **Jaeger All-in-One**: Ingests OTLP gRPC spans on port 4317 and provides a visualization console on port 16686 to inspect distributed trace execution across Go, Python, and RabbitMQ workers.
- **Request Context Propagation**: HTTP `X-Trace-Id` headers are returned in client responses to correlate user sessions directly with backend distributed trace spans.

## 5. Tech Stack

| Layer | Technology | Function in Project |
|---|---|---|
| Core Backend Service | Go 1.25, Go Fiber v2 | Internal API routing, JWT auth, store/territory domain logic, order lifecycle, batch sync, and outbox publisher. |
| Inventory Service | Go 1.25, gRPC, FastHTTP | Multi-warehouse stock tracking, two-phase reservation protocol, and SSE warehouse event streaming. |
| AI Credit Engine | Python 3.11, gRPC | Microservice evaluating store credit limits and past-due payment histories before order approval. |
| Notification Service | NestJS 10, TypeScript | RabbitMQ consumer service orchestrating email, mock WhatsApp, and Telegram alert delivery. |
| Relational Storage | PostgreSQL 16 | Primary ACID transactional datastore for orders, visits, staff, outbox events, and immutable audit logs. |
| Document Database | MongoDB 7 | Denormalized datastore for dynamic packaging/promo product catalogs and territory sales reports. |
| Distributed Mutex & Cache | Redis 7 | Atomic distributed locking using Lua evaluation scripts and time-bound inventory allocation holds. |
| Message Broker | RabbitMQ 3.13 | Topic exchange message broker (`routeforce.events`) enabling asynchronous event-driven service integration. |
| Document Generator | gofpdf (Go) | Background PDF rendering engine producing official tax invoices and delivery order documents. |
| Local Email Testing | Mailpit | Local SMTP capture server enabling HTML email rendering validation without external network calls. |
| Supervisory Web Console | React 18, Vite 6, Leaflet | Desktop management portal for geofence compliance visualization, tiered order approvals, and territory KPIs. |
| Field Sales PWA | React 18, Vite 6, `react-native-web` | Mobile-optimized PWA providing local storage caching and client-side transaction generation (ULID). |
| Distributed Tracing | OpenTelemetry, Jaeger 1.57 | End-to-end distributed span collection and tracing infrastructure across polyglot microservices. |
| Container Orchestration | Docker, Docker Compose | Orchestration configuration managing 10 application containers and infrastructure services. |
| Load Testing | k6 | Concurrency benchmarking tool validating stock race conditions, order creation, and batch sync SLAs. |
| CI Pipeline | GitHub Actions | Automated workflow executing Go unit tests, Python pytest, and frontend builds on pull requests. |

## 6. Limitations & Roadmap

### Known System Limitations
- **Single-Node Redis Instance**: Redis operates as an isolated single container within Docker Compose, without Sentinel or Cluster topologies configured for failover resilience.
- **Time-Based Outbox Polling**: Outbox event publishing relies on periodic database polling at 1-second intervals rather than Change Data Capture (CDC) via PostgreSQL Write-Ahead Logs (WAL).
- **Mocked External Communication Gateways**: WhatsApp and Telegram adapters in `notification-service` are implemented as internal structured logger mocks, lacking live connections to commercial third-party messaging APIs.
- **Web Storage Client Persistence**: Offline caching in `field-client` relies on browser `localStorage` and memory stores rather than an embedded native SQLite engine.
- **Manual Review Conflict Handling**: Sync conflicts are flagged with a `manual_review` status in `sync_conflict_log`, lacking an interactive three-way visual resolution interface for field representatives.

### Engineering Roadmap
- Deploy Redis Sentinel or Redis Cluster configurations to support high-availability distributed mutex failover.
- Transition the Transactional Outbox publisher from database polling to Change Data Capture (CDC) via Debezium or PostgreSQL logical replication.
- Connect WhatsApp and Telegram adapters in `notification-service` to certified enterprise messaging BSPs and Telegram bot webhooks.
- Package the field client as a native mobile application (iOS/Android) leveraging embedded SQLite engines for local persistence.
- Implement an interactive supervisor conflict resolution screen within the admin dashboard to streamline reconciliation workflows.

## 7. Lessons Learned

- **Hexagonal Boundaries Protect Core Business Rules**: Decoupling the domain layer from transport adapters enabled a complete migration of the HTTP layer from `net/http` to Go Fiber v2 without modifying a single line of Use Case logic, price snapshot rules, or entity models.
- **Client-Side ID Generation is Crucial for Offline Systems**: In offline-first workflows, generating collision-free, time-sortable ULIDs at the client layer is essential to establish relational links between local entities prior to upstream network synchronization.
- **Polyglot Microservices Require Strict Binary Contracts**: Pairing Go for low-latency transactional execution with Python for analytical credit modeling proved seamless due to strict gRPC Protobuf contracts and standardized OpenTelemetry distributed tracing across language boundaries.
