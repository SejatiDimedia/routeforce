# Project Detail: RouteForce Distributed Systems Architecture

This technical document details the architectural decisions, concurrency controls, messaging reliability patterns, and verification testing on the RouteForce distribution platform. For business context and field operational background, refer to the Summary document.

---

## 1. Role & Scope

- **Role**: Fullstack & Systems Engineer, senior-level transactional systems portfolio project.
- **Team Structure**: Solo engineer (commit author: `SejatiDimedia`).
- **Project Inspiration**: Conceived and engineered by analyzing and implementing real-world enterprise requirements for a Sales Force Automation (SFA) and Route-to-Market platform in the FMCG sector.
- **Implementation Scope**:
  - Architectural design for hexagonal boundaries, relational schemas, and document models.
  - Development of core transactional microservice (`order-service`) using Go Fiber v2.
  - Development of gRPC-based inventory microservice with Redis distributed locking (`inventory-service`).
  - Development of Python-based credit risk evaluation engine (`ai-service`) over gRPC.
  - Development of event-driven omnichannel notification microservice using NestJS and RabbitMQ (`notification-service`).
  - Implementation of asynchronous messaging resilience using the Transactional Outbox Pattern, Centralized Dead Letter Exchange (DLX), Dead Letter Queues (DLQ), and Smart Progressive Retries (Exponential Backoff).
  - Implementation of offline sales client PWA (`field-client`) and supervisor/owner desktop portal (`admin-dashboard`).
  - Containerization orchestration via Docker Compose, OpenTelemetry/Jaeger tracing, and GitHub Actions CI pipelines.

---

## 2. Architecture

### System Component Diagram

```mermaid
graph TD
    subgraph Clients["Client Tier"]
        AdminWeb["Admin & Supervisor Portal<br/>(React 18 + Vite :3000)"]
        FieldPWA["Field Client PWA<br/>(React 18 + react-native-web :3001)"]
    end

    subgraph CoreServices["Microservices Tier"]
        OrderSvc["order-service (:8081 REST / :50051 gRPC)<br/>Go Fiber v2 | Hexagonal Architecture<br/>Auth, Store, Visit, Order, Outbox & Invoice Worker"]
        InvSvc["inventory-service (:8082 REST / :50052 gRPC)<br/>Go gRPC | Redis Mutex | Stock Mutation"]
        AISvc["ai-service (:50053 gRPC)<br/>Python 3.11 | Credit Risk Scoring Engine"]
        NotifSvc["notification-service (:3002 HTTP)<br/>NestJS 10 + TypeScript | RabbitMQ Consumer"]
    end

    subgraph DataInfra["Data & Infrastructure Tier"]
        Postgres[("PostgreSQL 16<br/>Transactional Source of Truth<br/>(Orders, Visits, Outbox, Invoices)")]
        Mongo[("MongoDB 7<br/>CQRS Read Model<br/>(Product Catalog, Territory Reports)")]
        RedisCache[("Redis 7<br/>Distributed Mutex Locks<br/>TTL Stock Reservations")]
        Rabbit["RabbitMQ 3.13<br/>Topic Exchange: routeforce.events"]
        DLX["RabbitMQ DLX<br/>Direct Exchange: routeforce.dlx"]
        DLQ_Inv[("DLQ Invoices<br/>routeforce.invoices.dlq")]
        DLQ_Notif[("DLQ Notifications<br/>routeforce.notifications.dlq")]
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
    InvSvc -->|SETNX Mutex & Lua TTL Key| RedisCache
    OrderSvc -->|Poll & Publish Outbox Events| Rabbit
    Rabbit -->|routeforce.notifications| NotifSvc
    Rabbit -->|routeforce.invoice.generation| OrderSvc

    %% Dead Letter Queue Routing (Fault Tolerance)
    OrderSvc -.->|NACK requeue=false| DLX
    NotifSvc -.->|NACK requeue=false| DLX
    DLX -->|invoices.dead| DLQ_Inv
    DLX -->|notifications.dead| DLQ_Notif

    %% Outbound Notifications & Tracing
    NotifSvc -->|SMTP Port 1025| Mailpit
    OrderSvc -.->|OTel Tracing| Jaeger
    InvSvc -.->|OTel Tracing| Jaeger
    AISvc -.->|OTel Tracing| Jaeger
```

### Component Responsibilities

- **`order-service`**:
  - Manages JWT authentication and Role-Based Access Control (Admin, Supervisor, Sales Rep, Warehouse).
  - Maintains master data for territories, retail stores, sales visits, and order lifecycle states.
  - Validates physical store presence using Haversine GPS geofencing calculations (*Geofencing Audit Guard*).
  - Ingests offline batch transaction payloads at `/api/v1/sync/batch` returning HTTP 207 Multi-Status responses.
  - Enforces multi-tier approval governance with immutable, append-only audit trail logging.
  - Executes a Transactional Outbox worker publishing domain events to RabbitMQ exchange `routeforce.events`.
  - Runs an internal `InvoiceConsumer` asynchronously rendering PDF invoices with Smart Retries (3x backoff) and dead-lettering unrecoverable errors to `routeforce.invoices.dlq`.
- **`inventory-service`**:
  - Manages multi-warehouse stock ledgers and mutation logs (`stock_mutation`).
  - Provides gRPC endpoints for a two-phase stock reservation protocol: `ReserveStock`, `ConfirmStock`, and `ReleaseStock`.
  - Eliminates race conditions and overselling during concurrent order entries using Redis distributed mutexes executed via atomic Lua scripts.
  - Broadcasts live warehouse inventory updates via Server-Sent Events (SSE) at `/api/v1/warehouse/events`.
- **`ai-service`**:
  - Python 3.11 microservice serving the gRPC `EvaluateCreditRisk` endpoint.
  - Computes credit risk scores (0–100), risk tiers (`LOW`, `MEDIUM`, `HIGH`), and recommendations (`APPROVE`, `SUPERVISOR_APPROVAL_REQUIRED`, `FORCE_COD`) based on credit utilization and past-due payment histories.
- **`notification-service`**:
  - NestJS 10 microservice consuming `routeforce.notifications` from RabbitMQ.
  - Routes business events (`order.created`, `order.confirmed`, `order.rejected`, `invoice.regenerate`, `credit_risk.high`) across multiple communication channels.
  - Implements fail-fast schema validation, progressive retries for downstream network timeouts, and automatic error evacuation to `routeforce.notifications.dlq`.
  - Dispatches official email confirmations and invoice download links via SMTP (Nodemailer to Mailpit), alongside simulated WhatsApp and Telegram Bot dispatches.
- **`admin-dashboard`**:
  - Desktop supervisor portal built with React 18, Vite, and Leaflet for sales route tracking, geofence verification, tiered order approvals, and territory KPI analytics.
- **`field-client`**:
  - Offline-first mobile PWA for field sales reps built with React 18 and `react-native-web`, featuring browser-local storage (IndexedDB), client-side ULID generation, and network connectivity state listeners.

---

## 3. Technical Decisions & Challenges

### 3.1 HTTP Adapter Migration to Go Fiber v2
- **Problem**: The initial implementation using Go's standard library `net/http.ServeMux` required manual path splitting, custom rate limiting and CORS middleware, and repetitive JSON decoding boilerplate (`docs/PRD_FIBER_MIGRATION.md`).
- **Decision**: Replaced the HTTP inbound adapter layer with Go Fiber v2, leveraging declarative routing, route grouping (`/api/v1`), native middlewares (`limiter`, `cors`, `recover`), and the `otelfiber` tracing instrumentation plugin.
- **Rationale & Trade-off**: Clean hexagonal architecture ensured the framework migration was completely confined to the adapter layer without touching Domain or Use Case logic. The `fasthttp` engine optimizes for zero-allocation memory reuse to sustain intense mobile sync bursts. Trade-off: Sacrifices direct compatibility with Go's standard `http.Handler` interface.
- **Evidence**: Implemented in `order-service/cmd/main.go` and `order-service/internal/adapter/inbound/http/`.

### 3.2 Concurrent Stock Allocation: Two-Phase Reservation & Redis Mutex
- **Problem**: Multiple sales reps booking the same inventory concurrently risks race conditions and warehouse overselling if guarded only by traditional database read-modify-write patterns.
- **Decision**: Implemented a two-phase stock reservation protocol (`ReserveStock` -> `ConfirmStock`/`ReleaseStock`) protected by a Redis distributed mutex using `SETNX` with release validation executed via atomic Lua scripts.
- **Rationale & Trade-off**: Product IDs are lexicographically sorted (`sort.Slice`) prior to lock acquisition to prevent multi-item deadlocks. A 900-second (15-minute) TTL auto-expires abandoned reservations if orders are canceled. Trade-off: Introduces hard dependency on Redis; requests fail if locks cannot be acquired within 15 retries (40ms backoff interval).
- **Evidence**: Implemented in `inventory-service/internal/application/reserve_stock.go` and `inventory-service/internal/adapter/outbound/redis/lock_manager.go`. Verified under k6 in `loadtest/stress_stock_race.js`.

### 3.3 Guaranteed Event Delivery: Transactional Outbox Pattern
- **Problem**: Avoid dual-write anomalies where order mutations commit to PostgreSQL, but publishing events to RabbitMQ fails due to temporary network glitches or broker downtime.
- **Decision**: Order records and domain events are persisted in the `outbox_event` table within a single atomic PostgreSQL ACID transaction. A background worker polls pending events every 1 second and publishes them to the `routeforce.events` exchange.
- **Rationale & Trade-off**: Guarantees at-least-once message delivery. Events are flagged as failed after 5 retries. Trade-off: Introduces eventual consistency bounded by the 1-second polling interval, requiring downstream message consumers to be strictly idempotent.
- **Evidence**: Implemented in `order-service/internal/application/outbox_publisher.go` and database schema `000002_outbox_event.up.sql`.

### 3.4 Asynchronous Messaging Resilience: Centralized DLX, DLQ, & Smart Retry Backoff
- **Problem**: In event-driven systems, naive consumer error handling introduces two critical failure modes: infinite poison pill loops if messages are unconditionally requeued (`requeue=true`), or silent data loss if unprocessable messages are simply dropped or acknowledged.
- **Decision**:
  1. Configured core work queues (`routeforce.invoice.generation` and `routeforce.notifications`) with `x-dead-letter-exchange: routeforce.dlx` and domain-specific routing keys (`invoices.dead` and `notifications.dead`).
  2. Enforced strict error classification on consumers:
     - **Permanent / Schema Failures** (invalid JSON syntax or missing `order_id`): Immediately evacuated to the DLQ via `msg.Nack(false, false)` (*fail-fast*).
     - **Transient / Outage Failures** (PostgreSQL timeouts, storage disk busy, or notification gateway RTOs): Handled via *Smart Progressive Retries (Exponential Backoff)* up to 3 attempts (1s, 2s delays) before safely routing to the DLQ.
  3. Established dedicated DLQs (`routeforce.invoices.dlq` and `routeforce.notifications.dlq`) where RabbitMQ automatically attaches forensic `x-death` metadata headers (rejection reason, origin queue, and timestamps).
- **Rationale & Trade-off**: Guarantees *Zero Data Loss*, prevents production queue lockups, and provides complete forensic trails for operational re-processing via RabbitMQ Shovel once downstream systems recover. Trade-off: Requires monitoring and operational procedures to ensure dead-lettered messages do not accumulate unchecked.
- **Evidence**: Implemented in `order-service/internal/adapter/inbound/rabbitmq/invoice_consumer.go`, `notification-service/src/consumers/order-event.consumer.ts`, and verified by unit and integration suites in `order-service/internal/adapter/inbound/rabbitmq/invoice_consumer_test.go`.

### 3.5 Separation of Workloads: CQRS Read Model in MongoDB
- **Problem**: Heavy territory aggregation queries and flexible product catalog searches (active promotions and tiered packagings) degraded the transactional PostgreSQL database during operational hours.
- **Decision**: Adopted Command Query Responsibility Segregation (CQRS), maintaining normalized write models in PostgreSQL 16 and denormalized read models in MongoDB 7 (`product_catalog` and `sales_report_by_territory`).
- **Rationale & Trade-off**: Document collections allow instant catalog and territory performance retrieval without complex table joins. Trade-off: Requires periodic synchronization between PostgreSQL entities and MongoDB collections, operating under an eventual consistency model.
- **Evidence**: Implemented in `order-service/internal/adapter/outbound/mongo/` and verified via `scripts/test_mongodb_reporting.sh`.

### 3.6 Offline Field Operations: Client-Side ULID & HTTP 207 Multi-Status Sync
- **Problem**: Sales reps operate in zero-connectivity areas; booking orders and check-ins cannot wait for server coordination, and bulk sync batches must not fail completely if a single record encounters a conflict.
- **Decision**: Generated transaction primary keys (`visit_id` and `order_id`) directly on mobile devices using time-sortable 26-character Crockford Base32 ULIDs. Batches sync to `/api/v1/sync/batch`, returning HTTP 207 Multi-Status responses.
- **Rationale & Trade-off**: Client-side ULID generation allows local entity relationships to form before network synchronization. HTTP 207 isolates synced records (`synced_visits`, `synced_orders`) from conflicting records (`conflicts`) without rolling back valid items. Trade-off: Requires server-side conflict audit logging (`sync_conflict_log`) and supervisor manual review queues.
- **Evidence**: Implemented in `field-client/src/lib/ulid.js`, `order-service/internal/domain/order.go` (`GenerateULID`), and `order-service/internal/application/sync_batch.go`.

### 3.7 Polyglot Microservices: Credit Risk Evaluation via Python gRPC
- **Problem**: Credit health scoring and algorithmic store profiling are most productively implemented in Python's data ecosystem, yet must integrate with Go's transactional pipeline with minimal overhead.
- **Decision**: Isolated the credit risk scoring engine into a standalone Python 3.11 microservice (`ai-service`) communicating with `order-service` via high-performance binary gRPC (`ai_service.proto` on port 50053).
- **Rationale & Trade-off**: Binary Protobuf serialization ensures strict cross-service typing and sub-millisecond RPC latencies. Trade-off: Increases deployment footprint by maintaining Python and Go runtimes across containerized infrastructure.
- **Evidence**: Implemented in `ai-service/src/server.py`, `order-service/internal/adapter/outbound/ai/ai_client.go`, and `ai-service/tests/test_risk_scorer.py`.

### 3.8 Procurement Governance: Multi-Tier Approval & Immutable Audit Trail
- **Problem**: High-value orders or requests from credit-compromised stores expose distributors to bad debt if approved unilaterally without dual authorization (*Two-Eye Principle*).
- **Decision**: Implemented a 3-tier authorization model:
  - **Tier 0 (Auto-Approve)**: Orders < Rp 10,000,000 from low-risk stores immediately transition to `confirmed`.
  - **Tier 1 (Supervisor Review)**: Orders Rp 10,000,000–Rp 50,000,000 or medium-risk require Area Supervisor sign-off.
  - **Tier 2 (Owner Escalation)**: Orders > Rp 50,000,000 or high-risk require two-stage verification (Supervisor Endorsement -> Final Distributor Owner Sign-off).
  Every approval, rejection, and escalation is logged to an append-only `order_audit_trail` table.
- **Rationale & Trade-off**: Guarantees financial governance and internal audit compliance. Trade-off: Introduces manual operational latency for large procurement orders.
- **Evidence**: Implemented in `order-service/internal/domain/order.go` (`DetermineApprovalTier`, `Approve`, `Reject`), use case `approve_order.go`, and database schema `000001_init_schema.up.sql`.

---

## 4. Verification Testing & Observability

### Concurrency & Load Testing (k6)
- **Concurrent Stock Contention (`stress_stock_race.js`)**:
  - Configuration: 100 virtual users (VUs) executing 100 simultaneous iterations competing for 10 units of the same stock item.
  - Threshold Verification:
    - `race_success_orders`: Exactly 10 orders confirmed (HTTP 201).
    - `race_insufficient_stock_orders`: Exactly 90 orders rejected with HTTP 422 (*insufficient stock*).
    - `race_unexpected_errors`: Exactly 0 unexpected errors.
- **Offline Batch Sync Stress Test (`stress_sync_batch.js`)**:
  - Configuration: Scaled up to 40 concurrent VUs streaming bulk offline store visit and order batches.
  - SLA Verification: p95 response time < 800ms, p99 < 1500ms, with a `batch_sync_success_rate` > 98%.
- **Order Placement Concurrency Test (`stress_create_order.js`)**:
  - Configuration: Stepped load ramp up to 50 concurrent VUs.
  - SLA Verification: p95 response time < 600ms, p99 < 1200ms, with an `order_success_rate` > 98%.

### Unit, Integration, & DLQ Resilience Testing
- **Go Backend**: Tested via Arrange-Act-Assert (AAA) pattern covering order use cases, snapshot pricing calculations, TTL reservation limits, multi-tier approvals, and batch sync parsing. All packages in `internal/application` and `internal/domain` pass 100%.
- **Queue Fault Tolerance & DLQ Verification (`invoice_consumer_test.go`)**:
  - `TestInvoiceConsumer_MissingOrderID_RejectsToDLQ`: Verifies corrupt payloads missing `order_id` immediately trigger NACK `requeue=false` (fail-fast DLQ routing).
  - `TestInvoiceConsumer_OrderNotFound_RejectsToDLQ`: Verifies database query failures execute 3x progressive backoff retries before executing NACK `requeue=false`.
  - `TestInvoiceConsumer_ValidOrder_AcksSuccess`: Verifies successful transactions render PDF documents to storage and issue manual ACKs.
  - `TestInvoiceConsumer_LiveRabbitMQ_DLQ_Simulation`: Live E2E integration test publishing poison pills to a running RabbitMQ broker and asserting message arrival in `routeforce.invoices.dlq` with `x-death` headers.
- **Python Backend**: Unit tested via pytest in `ai-service/tests/test_risk_scorer.py` verifying low-risk, high-risk, and zero-credit store profiles.
- **Frontend Suites**: Node.js test runner suites in `admin-dashboard` (`test/dashboard.test.js`) and `field-client` (`test/sync.test.js`) validating KPI summaries, high-value filters, and ULID store-and-forward queues.
- **Shell Integration Verification**: 9 automated test suites in `scripts/`: `test_auth.sh`, `test_visit.sh`, `test_order_core.sh`, `test_inventory_reservation.sh`, `test_outbox_events.sh`, `test_offline_sync.sh`, `test_mongodb_reporting.sh`, `test_invoice_async.sh`, and `test_admin_dashboard.sh`.

### Distributed Tracing & Observability
- **OpenTelemetry SDK**: Instrumented across all three backend services (`order-service` via `otelfiber` and `otelgrpc`; `inventory-service` via `otelgrpc` and Redis spans; `ai-service` via `opentelemetry-instrumentation-grpc`).
- **Jaeger All-in-One**: Ingests OTLP gRPC spans on port 4317 and serves visual trace timelines at port 16686, tracing transactions spanning Go, Python, and RabbitMQ message pipelines.
- **Request Correlation**: Injects `X-Trace-Id` headers into API responses to correlate client-facing transaction logs directly with distributed trace spans.

---

## 5. Tech Stack

| Architectural Layer | Technology | Role in System |
|---|---|---|
| Core Backend Service | Go 1.25, Go Fiber v2 | Internal API gateway, JWT auth, store registry, order workflows, offline sync, outbox workers, and invoice consumers. |
| Inventory Service | Go 1.25, gRPC, FastHTTP | Multi-warehouse stock ledger, two-phase reservation protocol, and live warehouse SSE streams. |
| AI Credit Engine | Python 3.11, gRPC | Algorithmic store credit scoring and credit risk tiering prior to order approval. |
| Notification Service | NestJS 10, TypeScript | RabbitMQ consumer with fail-fast validation, smart retries, and multi-channel dispatch (Email, WhatsApp mock, Telegram). |
| Relational Storage | PostgreSQL 16 | Primary ACID transactional storage (orders, stores, users, outbox events, and audit trails). |
| Document Database | MongoDB 7 | Denormalized storage for flexible product catalogs and CQRS territory performance reporting. |
| Distributed Lock & Cache | Redis 7 | Atomic distributed locking via Lua scripts and TTL-based temporary stock reservation locks. |
| Message Broker & Reliability | RabbitMQ 3.13 | Topic exchange (`routeforce.events`), Centralized Direct DLX (`routeforce.dlx`), and Dedicated DLQs (`invoices.dlq`, `notifications.dlq`). |
| Document Renderer | gofpdf (Go) | Asynchronous background PDF rendering for official sales invoices and delivery manifests. |
| Local Email Testing | Mailpit | Local SMTP capture server validating HTML invoice templates without public internet dependencies. |
| Supervisory Web Console | React 18, Vite 6, Leaflet | Web management portal for route tracking, store geofence audits, multi-tier approvals, and analytics. |
| Field Sales PWA | React 18, Vite 6, `react-native-web` | Mobile-optimized PWA with client-side IndexedDB storage and offline ULID generation. |
| Distributed Tracing | OpenTelemetry, Jaeger 1.57 | End-to-end distributed latency and span tracing across polyglot microservices. |
| Container Orchestration | Docker, Docker Compose | Orchestrates 10 containerized services and infrastructure components within an isolated virtual network. |
| Load Testing | k6 | Automated concurrency stress testing for stock contention, order creation, and batch sync. |
| CI Pipeline | GitHub Actions | Automated linting, Go unit tests, Python pytest, and frontend compilation on pull requests. |

---

## 6. Limitations & Future Roadmap

### Current Limitations
- **Single-Node Redis Instance**: Redis operates as a single container in Docker Compose without Redis Sentinel or Cluster for high-availability failover.
- **Polling Outbox Worker**: Outbox events are polled every 1 second from PostgreSQL, rather than relying on log-based Change Data Capture (CDC) via PostgreSQL WAL.
- **Mocked Third-Party Messaging**: WhatsApp and Telegram adapters in `notification-service` are implemented as internal simulation logs rather than live commercial gateway APIs.
- **Web Storage on Mobile PWA**: Offline storage relies on browser IndexedDB/localStorage rather than native embedded SQLite engines.
- **Manual Conflict Resolution**: Sync conflicts are tagged as `manual_review` and require supervisor intervention.

### Future Roadmap
- Transition to Redis Cluster/Sentinel topology for distributed locking high availability.
- Integrate Debezium or PostgreSQL Logical Replication for zero-latency change data capture publishing.
- Connect production-grade WhatsApp Business and Telegram Bot API gateways.
- Compile field-client into native iOS/Android binaries with embedded SQLite via React Native.
- Implement an automated Dead Letter Queue (DLQ) Shovel/Replay visual tool on the supervisor console.

---

## 7. Key Learnings

- **Hexagonal Architecture Decoupling**: Strict boundaries between domain logic and adapters proved invaluable when migrating the entire HTTP layer from `net/http` to Go Fiber v2; business logic and entity rules remained 100% untouched.
- **Message Queue Failure Separation**: Asynchronous fault tolerance requires distinguishing between permanent schema errors (which must immediately fail-fast to the DLQ) and transient outage errors (which require progressive exponential retries before evacuation).
- **Client-Side ID Generation in Offline Architectures**: In offline-first systems, time-sortable client-generated IDs like ULIDs are essential to enable relational data integrity locally before network synchronization occurs.
- **Polyglot Service Orchestration Requires Strict Binary Contracts**: Pairing Go for low-latency transaction processing with Python for data analytics operates cleanly when anchored by rigid Protobuf gRPC contracts, backed by OpenTelemetry for unified visibility.
