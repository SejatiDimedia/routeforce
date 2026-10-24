# STAR Summary (CV & LinkedIn) — RouteForce

### Situation
Fast-moving consumer goods (FMCG) distribution networks suffered severe operational bottlenecks due to field sales disconnected by poor cellular connectivity, warehouse overselling from concurrent uncoordinated order entries, lack of verified physical store presence, and financial exposure from unvetted high-value store credit orders.

### Task
Architect and engineer an enterprise-grade route-to-market and sales force automation system supporting offline-first execution, race-free warehouse stock reservation, automated store credit scoring, and multi-tier approval governance backed by end-to-end observability.

### Action
Engineered a hexagonal polyglot microservices architecture featuring Go Fiber v2 (`order-service`) with Transactional Outbox workers over RabbitMQ, Go gRPC (`inventory-service`) with Redis distributed mutex locks via Lua scripts, Python 3.11 (`ai-service`) for store credit evaluation via gRPC, client-side ULID store-and-forward synchronization on a React PWA, and full OpenTelemetry/Jaeger tracing integration across 10 orchestrated containers.

### Result
Delivered a verified resilient architecture demonstrating zero over-allocation under concurrent load testing (100 simultaneous requests competing for 10 units), an offline batch sync success rate exceeding 98% with p95 latency under 800ms, non-blocking asynchronous PDF invoice rendering, and 100% passing suites across unit, integration, and CI testing pipelines.
