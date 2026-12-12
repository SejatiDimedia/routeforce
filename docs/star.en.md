# STAR Summary — RouteForce
> **Primary Focus & Core Competency**: **Distributed Data Reliability, Fault Tolerance, & Offline-First Resiliency**  
> *(Ensuring Zero Data Loss during network drops or downstream service outages, race-free warehouse stock concurrency, and seamless offline-first execution in cellular dead zones)*

### Situation
Field sales representatives in the FMCG distribution industry frequently struggled to record orders because retail stores were located in cellular dead zones. Meanwhile, headquarters required real-time order visibility, warehouse stock was vulnerable to race conditions and overselling during simultaneous booking bursts, and verifying physical store visits was difficult.

### Task
Architect and engineer an enterprise-grade distributed microservices system (Go, Python, TypeScript) focused on **Distributed Data Reliability & Offline-First Resiliency**, with the following specifications:
- **Offline-First Operations**: Enable field sales reps to seamlessly log visits and book orders on mobile devices without an active internet connection.
- **Transaction Reliability (Zero Data Loss)**: Ensure transaction data is never lost during network drops or downstream service disruptions.
- **Warehouse Concurrency Control**: Prevent stock over-allocation when hundreds of concurrent sales agents book the same SKU simultaneously.
- **Workload Segregation (CQRS)**: Decouple high-frequency transactional order writes from resource-intensive territory reporting aggregations.
- **Credit Risk & Approval Governance**: Automate dynamic store credit evaluations and enforce tiered Multi-Tier Approval workflows before fulfillment.
- **Distributed Observability**: Implement unified end-to-end tracing across services to detect latency bottlenecks in real time.

### Action
- **Core Microservice (Go Fiber v2)**: Built `order-service` following Clean Hexagonal Architecture (Ports and Adapters) on top of the FastHTTP engine, isolating domain logic from databases and transport layers for seamless unit testing with mock interfaces.
- **CQRS Dual Database Pattern**: Used PostgreSQL 16 for transactional write operations requiring ACID guarantees (Command), and MongoDB 7 as a denormalized read model for product catalogs and territory analytics (Query).
- **Messaging Reliability & Dead Letter Queues (RabbitMQ)**:
  - Enforced the *Transactional Outbox Pattern* (`outbox_events`) within atomic PostgreSQL database transactions.
  - Configured a *Centralized Dead Letter Exchange* (`routeforce.dlx`) with dedicated quarantine queues (`routeforce.invoices.dlq`, `routeforce.notifications.dlq`).
  - Implemented *Smart Progressive Retries (Exponential Backoff)*: separating fail-fast schema validations from transient downstream outages with up to 3 retry attempts before DLQ evacuation, stamped with `x-death` audit headers.
- **Atomic Concurrency Control (Go gRPC & Redis Lock)**: Built `inventory-service` with an atomic two-phase stock reservation protocol (`ReserveStock` -> `ConfirmStock`/`ReleaseStock`) guarded by a Redis distributed mutex using Lua scripts.
- **Automated Credit Risk Assessment (Python gRPC)**: Developed `ai-service` via gRPC to evaluate store credit utilization and payment history on-the-fly prior to order approval.
- **Offline-First PWA & Geofencing Guard**: Developed a mobile PWA for field agents with client-side IndexedDB storage, time-sortable ULID transaction IDs, and GPS geofencing radius validation during store check-ins.
- **Asynchronous Background Processing**: Offloaded invoice PDF rendering (`gofpdf`) and omnichannel notifications (Email, WhatsApp mock, Telegram) to separate consumer workers to preserve low API latency.
- **Distributed Observability**: Instrumented all services with the OpenTelemetry SDK streaming to Jaeger for end-to-end distributed span tracing.

### Result
- **Zero Over-Allocation Under Concurrent Stress**: Proven under k6 concurrency load tests (100 concurrent virtual users competing for 10 units), successfully confirming exactly 10 orders and gracefully rejecting 90 with HTTP 422 (*insufficient stock*) without unexpected errors.
- **Offline Batch Sync Success Rate > 98%**: Ingested bulk offline store visit and order transaction batches via HTTP 207 Multi-Status with p95 latency below 800ms.
- **Queue Fault Tolerance Verified (Zero Data Loss)**: All error scenarios and downstream timeouts were safely routed to the DLQ with forensic `x-death` headers, preventing poison pill lockups and passing 100% of automated unit tests and live RabbitMQ simulation tests.
- **Sub-Millisecond Core API Latency**: Decoupling heavy invoice PDF generation and notifications to background workers kept primary order API response times sub-millisecond.
- **Accurate Field Visit Auditing**: GPS geofencing validation reliably flagged check-ins logged outside physical store boundaries, preventing attendance fraud.
