# 🚀 RouteForce Enterprise — Route-to-Market & Field Sales Automation Platform

RouteForce is a modern, high-performance distributed platform designed for FMCG / distribution enterprises to automate sales routes, field force operations, inventory allocation, and order fulfillment.

Built with **Go**, **Clean Hexagonal Architecture**, **Event-Driven Outbox Pattern**, **OpenTelemetry**, and **React**.

---

## 🏛️ Architecture Overview

```
                      +---------------------------------------+
                      |       Clients / Web Browsers          |
                      |  Admin Dashboard  |  Field Client PWA |
                      +---------+-----------------+-----------+
                                |                 |
                          (Nginx Reverse Proxy / SPA)
                                |                 |
                                v                 v
                      +---------------------------------------+
                      |         Order Service (:8081)         |
                      |  - JWT Authentication & RBAC          |
                      |  - Token Bucket IP Rate Limiting      |
                      |  - Stores, Territories & Visits       |
                      |  - Transactional Outbox (Postgres)    |
                      +-------+--------------------+----------+
                              |                    |
                 (gRPC :50052)|        (RabbitMQ)  |(gRPC :50053)
                              v                    v
         +--------------------------+   +--------------------------+
         | Inventory Service(:8082) |   |  AI Credit Risk (:50053) |
         | - Distributed Redis Lock |   |  - Realtime Credit Risk  |
         | - Multi-warehouse Stock  |   |  - Machine Learning Rule |
         +--------------------------+   +--------------------------+
                      |                               |
                      +---------------+---------------+
                                      |
                                      v
                      +-------------------------------+
                      |   Data & Observability Layer   |
                      | - PostgreSQL 16 (Relational)  |
                      | - MongoDB 7 (Read Model)      |
                      | - Redis 7 (Distributed Locks) |
                      | - RabbitMQ 3.13 (Events)      |
                      | - OpenTelemetry + Jaeger      |
                      +-------------------------------+
```

---

## 🔒 Production Security Hardening

This platform incorporates industry-standard security practices for production readiness:

1. **Credential Isolation**:
   - Zero hardcoded passwords in version control.
   - All secrets, database passwords, and connection strings managed via `.env` (with `.env.example` template provided).
2. **Cryptographic JWT Protection**:
   - High-entropy (256-bit) secret keys for token signing.
   - Production validation: startup fails immediately if `JWT_SECRET` is unset, default, or under 32 characters.
3. **CORS Defense**:
   - Configurable domain whitelist (`CORS_ALLOWED_ORIGINS`).
   - Strict origin validation with `Access-Control-Allow-Credentials: true` and preflight handling.
4. **Brute Force & DDoS Mitigation**:
   - In-memory per-IP Token Bucket Rate Limiter with automatic TTL cleanup.
   - Strict throttle on `/api/v1/auth/login` (brute-force defense).
   - Global rate limiter on API endpoints (100 req/s, burst 200).
5. **Infrastructure Port Isolation**:
   - All internal data stores (PostgreSQL, MongoDB, Redis, RabbitMQ broker, Jaeger OTLP, gRPC) are isolated within Docker networks or bound strictly to `127.0.0.1`.
6. **Containerized Production Frontends**:
   - Multi-stage Docker builds (`node:20-alpine` build -> `nginx:1.27-alpine` serve).
   - Security headers: `X-Frame-Options`, `X-Content-Type-Options`, `X-XSS-Protection`, `Referrer-Policy`.
   - Asset hashing with 1-year immutable caching (`/assets/*`).
   - Full SPA fallback (`try_files $uri $uri/ /index.html;`).
7. **Database Connection Pooling**:
   - Tuned pool parameters: `MaxOpenConns=25`, `MaxIdleConns=10`, `ConnMaxLifetime=5m`, `ConnMaxIdleTime=2m`.
8. **Probes & Health Monitoring**:
   - Standard `/health`, `/healthz`, `/livez`, and `/readyz` endpoints with live database ping checks on all services.

---

## 🚀 Quick Start (Production Docker Deployment)

### 1. Configure Environment Variables
```bash
cp .env.example .env
# Edit .env with your production credentials:
# nano .env
```

### 2. Launch Services with Docker Compose
```bash
# Build and start all 10 production containers
docker compose up -d --build
```

### 3. Verify Container Health
```bash
docker compose ps
```
All services should report `Up (healthy)` or `Up`.

### 4. Access the Applications
| Component | URL | Credentials / Notes |
|-----------|-----|---------------------|
| **Admin Dashboard** | `http://localhost:3000` | Supervisor / Owner Login |
| **Field Client (PWA)** | `http://localhost:3001` | Sales Rep Login |
| **Order Service API** | `http://localhost:8081` | REST API & Documentation |
| **Inventory Service API**| `http://localhost:8082` | REST API |
| **Jaeger Tracing UI** | `http://localhost:16686` | Distributed Spans & Traces |
| **RabbitMQ Console** | `http://localhost:15672` | `guest` / `guest` (via localhost) |

---

## 🧪 Testing & Verification

### Run Automated Unit & Integration Tests
```bash
# Order Service Tests
cd order-service && go test -v ./...

# Inventory Service Tests
cd inventory-service && go test -v ./...

# Admin Dashboard Frontend Tests
cd admin-dashboard && npm test

# Field Client Frontend Tests
cd field-client && npm test
```

### Health Check Probes
```bash
# Order Service Health
curl -s http://localhost:8081/healthz | jq .

# Inventory Service Health
curl -s http://localhost:8082/healthz | jq .

# Admin Dashboard Frontend Health
curl -s http://localhost:3000/health | jq .

# Field Client Frontend Health
curl -s http://localhost:3001/health | jq .
```

---

## 📜 License
Proprietary — RouteForce Team. All rights reserved.
