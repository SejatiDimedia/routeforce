# RouteForce: Distribution and Field Sales Automation for the FMCG Industry

An integrated operational platform for FMCG distributors and principals to manage sales routing, offline order booking in internet blank spots, race-free warehouse stock allocation, and asynchronous invoicing over an enterprise microservices architecture.

---

## Background & Project Inspiration

The **RouteForce** project originated as an engineering initiative to implement a high-standard solution based on real-world business requirements for a Sales Force Automation (SFA) and Route-to-Market platform in the FMCG industry.

Large-scale distribution operations involving hundreds of field sales representatives regularly face critical operational hurdles:

- **Connectivity Blank Spots**: Unstable or non-existent cellular reception in traditional markets and rural areas prevents sales reps from placing orders in real-time.
- **Stock Allocation Race Conditions**: Simultaneous order entries from multiple sales reps during peak hours trigger warehouse overselling (promising physical stock that has already run out).
- **Physical Store Presence Auditing**: Difficulty verifying whether sales reps actually conducted in-person visits to retail outlets or merely logged visits remotely.
- **Credit Default Exposure**: High-value orders approved without automated validation of store credit limits and past-due payment histories.
- **Data Loss & Queue Blocking Risks**: Asynchronous messaging systems risk dropping transactions during downstream outages, or alternatively locking up main queues with malformed payloads (*poison pill loops*).
- **Reporting Load Overhead**: Heavy territory-level sales aggregation queries severely degrade the primary transactional database during peak business hours.

---

## Architectural Solutions

RouteForce is engineered with a **Polyglot Microservices** architecture with clear domain boundaries:

1. **Offline-First Execution & Geofencing Validation**: Sales reps book orders and execute store check-ins completely offline via a mobile PWA (IndexedDB + time-sortable ULID). Sales GPS coordinates are strictly validated against store geofence radii to eliminate fraudulent visits.
2. **Atomic Race-Free Stock Reservations**: Managed by `inventory-service` (Go gRPC), warehouse stock ledger mutations are guarded by Redis Distributed Mutex Locks via atomic Lua scripts. A two-phase reservation protocol (`ReserveStock` -> `ConfirmStock`/`ReleaseStock`) guarantees zero double-allocation.
3. **CQRS Dual Database Pattern**: Transactional write operations (Command) commit to PostgreSQL 16 for ACID compliance, while denormalized read models (Query) for catalogs and territory reporting stream to MongoDB 7 for instantaneous analytics without join bottlenecks.
4. **Data Reliability (Transactional Outbox + DLQ + Smart Retry)**:
   - Orders and domain events are persisted within a single atomic database transaction (`outbox_events`).
   - Integrated with a *Centralized Dead Letter Exchange* (`routeforce.dlx`) and dedicated quarantine queues (`routeforce.invoices.dlq`, `routeforce.notifications.dlq`).
   - Features *Smart Progressive Retries (Exponential Backoff)*: transient failures (database or notification server timeouts) are retried up to 3 times with progressive delays, whereas permanent schema errors immediately fail-fast to the DLQ, ensuring zero data loss without stalling production pipelines.
5. **Automated Credit Risk Assessment**: A dedicated Python microservice (`ai-service`) calculates store credit health scores on-the-fly via gRPC before orders progress to multi-tier governance workflows.
6. **Asynchronous Document & Omnichannel Dispatch**: Invoice PDF rendering and delivery notes are offloaded to an asynchronous Go background worker, while multi-channel communications (Email, WhatsApp, Telegram, In-App Feed) are orchestrated by `notification-service` (NestJS).

---

## Results & Verification

- **Zero Over-Allocation Under Concurrent Stress**: Proven under k6 concurrency load testing (100 parallel virtual users competing for 10 stock units), confirming exactly 10 orders and gracefully rejecting 90 with zero unexpected errors.
- **Offline Batch Sync Success Rate > 98%**: The store-and-forward batch synchronization mechanism successfully ingested thousands of queued offline transactions in parallel with HTTP 207 Multi-Status responses and p95 latency under 800ms.
- **Queue Fault Tolerance Verified (Zero Data Loss)**: All error scenarios (corrupt payloads, missing database records, and server timeouts) are captured cleanly in the DLQ with forensic `x-death` headers, backed by a 100% pass rate across automated Go unit tests and live E2E RabbitMQ integration simulations.
- **Sub-Millisecond Core Latency**: Offloading heavy invoice PDF generation and multi-channel notifications to background consumers preserved sub-millisecond responsiveness on the primary order API.

---

## Tech Stack

- **Backend & Services**: Go 1.25 (Go Fiber v2, gRPC), Python 3.11 (gRPC), TypeScript (NestJS 10).
- **Data & Caching**: PostgreSQL 16, MongoDB 7, Redis 7 (Lua Scripting).
- **Message Broker & Reliability**: RabbitMQ 3.13 (Topic Exchange, Dead Letter Exchange, Dead Letter Queue, Outbox Pattern).
- **Frontend**: React 18, Vite 6, `react-native-web` (Offline-First PWA), Leaflet.
- **Observability & Testing**: OpenTelemetry, Jaeger 1.57, k6 Load Testing, Docker Compose.
