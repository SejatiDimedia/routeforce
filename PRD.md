# PRD: RouteForce — Offline-First Sales Force Automation (SFA)

**Versi:** 1.0
**Status:** Draft — untuk dikerjakan bertahap per fase
**Tujuan:** Portfolio project untuk melatih & membuktikan skill sesuai job spec Senior Fullstack Engineer (Go + high-throughput transactional system), dengan domain berbeda dari project sebelumnya (bukan POS/kasir)

---

## 0. Rules of Engagement (Cara Kerja Project Ini)

1. **Satu fase, satu branch.** AI menulis kode lengkap untuk satu fase dalam satu branch. Tidak lanjut ke fase berikutnya sampai fase sebelumnya di-review dan dipahami.
2. **Gerbang pemahaman (understanding gate).** Sebelum merge & lanjut fase baru, kamu harus bisa jelaskan ulang (dengan kata-kata sendiri) keputusan desain, alur data, dan alasan teknis di fase itu. Kalau belum bisa, kita ulang penjelasan/refactor dulu — bukan lanjut.
3. **Package installation manual.** Semua `go get`, `npm install`, `docker pull` dieksekusi oleh kamu, bukan otomatis oleh AI.
4. **Docker-first.** Semua service (Postgres, MongoDB, Redis, RabbitMQ, service Go) jalan lewat `docker-compose`. Tidak ada dependency yang diinstall langsung di OS host kecuali tooling development.
5. **Review checklist per fase** (Bagian 10.4) harus dicentang semua sebelum merge ke `develop`.

---

## 1. Overview

**Nama Project:** RouteForce — Sales Force Automation untuk distribusi FMCG/consumer goods, offline-first untuk sales rep lapangan.

**Deskripsi singkat:** Aplikasi yang dipakai sales rep untuk kunjungi toko/outlet di rute mereka, ambil order dari toko meski di area minim sinyal, cek & reservasi stok gudang secara real-time saat online, dan sinkronisasi otomatis begitu koneksi kembali. Backend berbasis microservices dengan pola hexagonal architecture, mendukung multi-gudang/multi-distributor.

**Strategi Frontend:** Ada dua target berbeda dengan pendekatan berbeda pula:
- **Core app (dipakai sales rep)** — satu codebase React Native, di-build ke mobile (iOS/Android) *dan* web lewat `react-native-web`, mengikuti pola cross-platform yang umum dipakai di industri POS/SFA production (RN → web → desktop Electron). Cocok karena fitur intinya (form order, list toko, checkin) tidak butuh animasi/gesture kompleks, jadi overhead `react-native-web` dapat diabaikan.
- **Dashboard admin/reporting (dipakai supervisor & owner dari desktop)** — dibangun terpisah sebagai React web murni (bukan lewat `react-native-web`), karena kemungkinan berisi chart/visualisasi data yang lebih kompleks dan dipakai eksklusif dari desktop browser, sehingga tidak perlu menanggung overhead cross-platform layer sama sekali.

**Kenapa project ini dibuat:** Mendalami pattern offline-first sync, reservation lock, outbox pattern, komunikasi gRPC antar service, dan data fleksibel (MongoDB) — dalam domain B2B distribusi yang berbeda total dari POS/kasir, sehingga portfolio lebih variatif dan menghindari kejenuhan mengerjakan domain yang sama berulang.

---

## 2. Problem Statement

Perusahaan distribusi FMCG dengan puluhan-ratusan sales rep di lapangan sering menghadapi:
1. **Sinyal internet buruk** di banyak wilayah kunjungan (pedesaan, area padat tanpa 4G stabil) — order tidak boleh gagal dibuat hanya karena sinyal hilang.
2. **Stok gudang tidak sinkron real-time** — sales rep janjikan barang ke toko padahal stok sudah habis dipesan sales rep lain di waktu bersamaan.
3. **Data kunjungan tidak terverifikasi** — perlu bukti sales rep benar-benar datang ke toko (geolocation check-in), bukan sekadar entri order dari kantor.
4. **Rekonsiliasi data lambat** — order yang dibuat offline oleh banyak device sekaligus perlu proses sync yang reliable, dengan penanganan konflik yang jelas (misal dua sales rep entri order ke toko yang sama dalam window offline yang tumpang tindih).
5. **Laporan penjualan per wilayah/rep lambat** kalau query langsung ke database transaksional yang sama dengan yang dipakai proses order real-time.

---

## 3. User Persona

| Persona | Kebutuhan Utama |
|---|---|
| **Sales Rep (Lapangan)** | Input order toko cepat, tetap bisa kerja walau sinyal hilang, tahu stok gudang terkini, checkin kunjungan dengan lokasi |
| **Admin Gudang (Warehouse Staff)** | Terima order masuk, konfirmasi/tolak berdasarkan stok riil, kelola mutasi stok |
| **Sales Supervisor (Area Manager)** | Pantau rute & performa sales rep di wilayahnya, approve order bernilai besar |
| **Principal/Owner Distributor** | Lihat laporan penjualan agregat lintas wilayah, analisa produk terlaris |
| **Sistem Toko (opsional, self-order channel)** | Toko bisa submit order langsung tanpa nunggu kunjungan sales rep (channel tambahan, mirip webhook aggregator) |

---

## 4. User Journey (contoh: Kunjungan & Order Offline)

1. Sales rep buka aplikasi (React Native) di pagi hari, rute kunjungan hari itu sudah ter-download sebelumnya (cache lokal).
2. Sampai di toko pertama, sales rep checkin — sistem catat lokasi GPS & waktu, disimpan lokal dulu karena sinyal di area itu lemah.
3. Sales rep buka katalog produk (sudah ter-cache di device dari sync terakhir), buat order untuk toko tersebut — order disimpan di SQLite lokal dengan ID ULID.
4. Order langsung tampil sebagai "tersimpan lokal, menunggu sync" — sales rep lanjut ke toko berikutnya tanpa delay.
5. Setelah beberapa kunjungan, sales rep sampai di area dengan sinyal. Aplikasi otomatis deteksi koneksi kembali.
6. Semua order & checkin yang menumpuk di-sync ke server satu per satu (store-and-forward).
7. Server terima order, cek & reservasi stok gudang (Redis), simpan ke Postgres, publish event ke RabbitMQ lewat outbox pattern.
8. Admin gudang menerima notifikasi order baru real-time, konfirmasi ketersediaan stok, proses picking.
9. Jika ternyata ada konflik (misal dua sales rep entri order untuk toko yang sama dalam window offline yang tumpang tindih, atau stok ternyata sudah habis direbut order lain), sistem tandai untuk review supervisor.

---

## 5. Core Features

1. **Visit & Check-in Management** — checkin/checkout kunjungan toko dengan geolocation, riwayat kunjungan
2. **Order Management** — buat, lihat, update status order dari sales rep maupun channel self-order toko
3. **Offline-First Sync** — local storage (SQLite), ULID generation, store-and-forward sync, conflict handling
4. **Stock Reservation & Warehouse Management** — reservasi stok atomic pakai Redis, audit trail mutasi stok, multi-gudang
5. **Product Catalog (fleksibel)** — data produk dengan varian/kemasan/promo disimpan di MongoDB
6. **Route & Territory Management** — assignment toko ke sales rep per wilayah
7. **Payment/Collection Tracking** — pencatatan pembayaran/piutang toko dengan idempotency
8. **Reporting/Analytics Dashboard** — agregat laporan penjualan per wilayah/rep di MongoDB, terpisah dari database transaksional; diakses lewat dashboard React web terpisah (bukan bagian dari app mobile/RN)
9. **Auth & RBAC** — login dengan role (sales_rep, warehouse_staff, supervisor, owner)
10. **Observability** — tracing request lintas service pakai OpenTelemetry
11. **AI Store Credit Risk Engine** — evaluasi otomatis kelayakan kredit toko via microservice Python gRPC untuk mencegah piutang macet (Bad Debt) dan mendeteksi risiko gagal bayar sebelum pesanan disetujui.

---

## 6. Data Modeling / ERD

### 6.1 PostgreSQL (Source of Truth Transaksional)

```
territory
├── id (PK, UUID)
├── name (varchar)               -- "Wilayah Bandung Timur"
└── created_at (timestamptz)

staff
├── id (PK, UUID)
├── territory_id (FK -> territory.id, nullable untuk warehouse_staff/owner)
├── name (varchar)
├── email (varchar, unique)
├── password_hash (varchar)
├── role (enum: sales_rep, warehouse_staff, supervisor, owner)
└── created_at (timestamptz)

store   -- toko/outlet pelanggan
├── id (PK, UUID)
├── territory_id (FK -> territory.id)
├── assigned_sales_rep_id (FK -> staff.id, nullable)
├── name (varchar)
├── address (text)
├── latitude (double precision)
├── longitude (double precision)
├── credit_limit (numeric)
└── created_at (timestamptz)

visit   -- kunjungan sales rep ke toko
├── id (PK, ULID as varchar(26))         -- generated client-side saat offline
├── store_id (FK -> store.id)
├── sales_rep_id (FK -> staff.id)
├── checkin_at_client (timestamptz)
├── checkin_lat (double precision)
├── checkin_lng (double precision)
├── checkout_at_client (timestamptz, nullable)
├── synced_at (timestamptz, nullable)
└── created_at (timestamptz)

product   -- data inti (referensial), detail fleksibel di MongoDB
├── id (PK, UUID)
├── sku (varchar, unique)
├── name (varchar)
├── base_price (numeric)
├── category (varchar)
└── is_active (boolean)

order
├── id (PK, ULID as varchar(26))         -- generated client-side saat offline
├── store_id (FK -> store.id)
├── sales_rep_id (FK -> staff.id, nullable jika channel self-order)
├── visit_id (FK -> visit.id, nullable)
├── channel (enum: field_visit, self_order)
├── status (enum: pending, confirmed, picking, shipped, delivered, cancelled)
├── payment_status (enum: unpaid, partial, paid)
├── total_amount (numeric)
├── created_at_client (timestamptz)
├── synced_at (timestamptz, nullable)
└── created_at (timestamptz)

order_item
├── id (PK, UUID)
├── order_id (FK -> order.id)
├── product_id (FK -> product.id)
├── qty (int)
├── price_at_order (numeric)
└── notes (text, nullable)

warehouse
├── id (PK, UUID)
├── name (varchar)
└── territory_id (FK -> territory.id)

warehouse_stock
├── id (PK, UUID)
├── warehouse_id (FK -> warehouse.id)
├── product_id (FK -> product.id)
└── current_stock (numeric)

stock_reservation
├── id (PK, UUID)
├── warehouse_stock_id (FK -> warehouse_stock.id)
├── order_id (FK -> order.id)
├── qty_reserved (numeric)
├── status (enum: reserved, confirmed, released, expired)
└── expires_at (timestamptz)

stock_mutation
├── id (PK, UUID)
├── warehouse_stock_id (FK -> warehouse_stock.id)
├── type (enum: in, out, adjustment)
├── qty (numeric)
├── reference_order_id (FK -> order.id, nullable)
└── created_at (timestamptz)

outbox_event
├── id (PK, UUID)
├── aggregate_type (varchar)     -- "order", "visit", "payment"
├── aggregate_id (varchar)
├── event_type (varchar)         -- "order.created", "order.confirmed"
├── payload (jsonb)
├── status (enum: pending, sent, failed)
├── created_at (timestamptz)
└── sent_at (timestamptz, nullable)

payment_collection
├── id (PK, UUID)
├── order_id (FK -> order.id)
├── collected_by (FK -> staff.id)
├── amount (numeric)
├── method (enum: cash, transfer, qris)
├── idempotency_key (varchar, unique)
├── status (enum: pending, verified, failed)
└── created_at (timestamptz)

sync_conflict_log
├── id (PK, UUID)
├── entity_type (varchar)        -- "order", "visit"
├── entity_id (varchar)
├── device_id (varchar)
├── conflict_type (varchar)      -- "duplicate_local_id", "stock_mismatch"
├── resolution (varchar)         -- "last_write_wins", "manual_review"
└── created_at (timestamptz)
```

**Relasi:**
- `territory` 1—N `staff`, 1—N `store`, 1—N `warehouse`
- `store` 1—N `visit`, 1—N `order`
- `staff` (sales_rep) 1—N `visit`, 1—N `order`
- `order` 1—N `order_item`, 1—N `stock_reservation`, 1—N `outbox_event`, 1—N `payment_collection`
- `product` 1—N `order_item`, 1—N `warehouse_stock`
- `warehouse` 1—N `warehouse_stock`
- `warehouse_stock` 1—N `stock_reservation`, 1—N `stock_mutation`

### 6.2 MongoDB (Data Fleksibel & Reporting)

```js
// Collection: product_catalog
{
  _id: ObjectId,
  product_id: "uuid-dari-postgres",
  name: "Minyak Goreng Sania 2L",
  category: "Sembako",
  packaging_variants: [
    { unit: "botol", conversion_to_base: 1 },
    { unit: "dus (isi 6)", conversion_to_base: 6 }
  ],
  active_promos: [
    { name: "Beli 5 Gratis 1", valid_until: ISODate, min_qty: 5 }
  ],
  image_url: "...",
  updated_at: ISODate
}

// Collection: sales_report_by_territory (denormalized, untuk reporting cepat)
{
  _id: ObjectId,
  territory_id: "uuid",
  date: ISODate,
  total_orders: 312,
  total_revenue: 45200000,
  active_sales_rep_count: 8,
  top_products: [
    { product_id: "uuid", name: "Minyak Goreng Sania 2L", qty_sold: 540 }
  ],
  visit_completion_rate: 0.87,   -- kunjungan selesai vs rencana rute
  generated_at: ISODate
}
```

---

## 7. API Specification

### 7.1 gRPC — Komunikasi Internal Antar Service

```protobuf
// order_service.proto
syntax = "proto3";
package order;

service OrderService {
  rpc CreateOrder (CreateOrderRequest) returns (CreateOrderResponse);
  rpc GetOrder (GetOrderRequest) returns (OrderResponse);
  rpc SyncOfflineData (SyncDataRequest) returns (SyncDataResponse);
}

message CreateOrderRequest {
  string store_id = 1;
  string sales_rep_id = 2;
  string visit_id = 3;
  repeated OrderItemInput items = 4;
  string channel = 5; // "field_visit" | "self_order"
}

message OrderItemInput {
  string product_id = 1;
  int32 qty = 2;
  string notes = 3;
}

message CreateOrderResponse {
  string order_id = 1;
  string status = 2;
}
```

```protobuf
// inventory_service.proto
syntax = "proto3";
package inventory;

service InventoryService {
  rpc ReserveStock (ReserveStockRequest) returns (ReserveStockResponse);
  rpc ConfirmStock (ConfirmStockRequest) returns (ConfirmStockResponse);
  rpc ReleaseStock (ReleaseStockRequest) returns (ReleaseStockResponse);
}

message ReserveStockRequest {
  string order_id = 1;
  string warehouse_id = 2;
  repeated StockItem items = 3;
}

message StockItem {
  string product_id = 1;
  double qty = 2;
}

message ReserveStockResponse {
  bool success = 1;
  string reason = 2; // kalau gagal, misal "insufficient_stock"
}
```

### 7.2 REST (eksternal: self-order channel toko, sync dari device sales rep, reporting)

| Endpoint | Method | Deskripsi |
|---|---|---|
| `/api/v1/auth/login` | POST | Login staff, return JWT |
| `/api/v1/routes/today` | GET | Ambil rute kunjungan hari ini untuk sales rep (di-cache di device) |
| `/api/v1/webhooks/self-order` | POST | Terima order langsung dari toko (channel self-order) |
| `/api/v1/webhooks/payment` | POST | Terima notifikasi payment gateway/collection |
| `/api/v1/sync/batch` | POST | Device kirim batch visit + order yang menumpuk saat offline |
| `/api/v1/orders/{id}` | GET | Detail order |
| `/api/v1/reports/territory` | GET | Laporan penjualan per wilayah (baca dari MongoDB) |

**Contoh: `POST /api/v1/sync/batch`**

Request:
```json
{
  "device_id": "salesrep-device-042",
  "visits": [
    {
      "local_id": "01HZY3K8N9QXR7VW2M4F8D6T5P",
      "store_id": "uuid-toko-1",
      "checkin_at_client": "2026-09-23T08:15:00+07:00",
      "checkin_lat": -6.914744,
      "checkin_lng": 107.609810
    }
  ],
  "orders": [
    {
      "local_id": "01HZY3K9P2XR8YW3N5G9E7U6Q1",
      "store_id": "uuid-toko-1",
      "visit_local_id": "01HZY3K8N9QXR7VW2M4F8D6T5P",
      "created_at_client": "2026-09-23T08:22:00+07:00",
      "items": [
        { "product_id": "uuid-produk-1", "qty": 5, "notes": "" }
      ]
    }
  ]
}
```

Response `200 OK`:
```json
{
  "synced_visits": [
    { "local_id": "01HZY3K8N9QXR7VW2M4F8D6T5P", "server_status": "recorded" }
  ],
  "synced_orders": [
    { "local_id": "01HZY3K9P2XR8YW3N5G9E7U6Q1", "server_status": "confirmed" }
  ],
  "conflicts": []
}
```

Response `207 Multi-Status` (sebagian gagal, misal stok habis):
```json
{
  "synced_visits": [ /* ... */ ],
  "synced_orders": [],
  "conflicts": [
    {
      "local_id": "01HZY3K9P2XR8YW3N5G9E7U6Q1",
      "reason": "insufficient_stock",
      "resolution_required": true
    }
  ]
}
```

**Validasi & Error Code:**

| Code | Kapan Terjadi |
|---|---|
| `400` | Payload invalid (field wajib kosong, tipe data salah) |
| `401` | Token JWT tidak valid/expired |
| `403` | Role tidak punya akses ke endpoint ini |
| `404` | Resource tidak ditemukan |
| `409` | Konflik (misal duplicate idempotency key) |
| `422` | Validasi bisnis gagal (misal stok tidak cukup, toko melebihi credit limit) |
| `500` | Internal server error |

---

## 8. Backend Architectural Guidelines

### 8.1 Prinsip yang Dipegang

- **SOLID**
  - *Single Responsibility*: tiap use case (`CreateOrder`, `RecordVisit`, `ReserveStock`) adalah satu struct/fungsi dengan satu tanggung jawab.
  - *Open/Closed*: tambah metode pembayaran baru tanpa ubah kode `PaymentService`, cukup implementasi interface `PaymentGateway` baru.
  - *Liskov Substitution*: semua implementasi repository interface bisa saling gantikan tanpa break behavior.
  - *Interface Segregation*: pisah interface per entity (`OrderRepository`, `VisitRepository`, `StockRepository`) — jangan satu interface besar untuk semua.
  - *Dependency Inversion*: service depend ke interface (port), bukan ke implementasi konkret (Postgres/Redis/dll).
- **KISS** — jangan over-engineer di awal (misal jangan langsung bikin routing algorithm optimasi rute yang kompleks kalau belum diminta di scope).
- **DRY** — logic yang dipakai berulang (misal validasi idempotency, kalkulasi ULID timestamp) dibuat sebagai shared middleware/package.
- **YAGNI** — jangan bangun fitur "jaga-jaga" yang belum ada di scope fase manapun (misal multi-currency, multi-bahasa — skip kalau tidak diminta).

### 8.2 Struktur Folder (Hexagonal, eksplisit inbound/outbound adapter)

```
order-service/
├── cmd/
│   └── main.go                    # wiring/dependency injection
├── internal/
│   ├── domain/
│   │   ├── order.go                # Entity Order, OrderItem
│   │   └── port.go                 # Interface: OrderRepository, EventPublisher
│   ├── application/
│   │   ├── create_order.go         # Use case
│   │   └── sync_offline_data.go    # Use case
│   └── adapter/
│       ├── inbound/
│       │   ├── grpc/
│       │   │   └── order_server.go
│       │   └── http/
│       │       └── sync_handler.go
│       └── outbound/
│           ├── postgres/
│           │   └── order_repository.go
│           ├── redis/
│           │   └── lock_client.go
│           └── rabbitmq/
│               └── outbox_publisher.go
├── migrations/
├── proto/
├── Dockerfile
└── go.mod
```

Struktur yang sama diulang untuk `inventory-service` dan `visit-service` (atau digabung `field-ops-service` kalau ingin lebih ramping).

### 8.3 Docker Compose (Infra Bersama)

```yaml
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_DB: routeforce
    ports: ["5432:5432"]

  mongodb:
    image: mongo:7
    ports: ["27017:27017"]

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]

  rabbitmq:
    image: rabbitmq:3-management
    ports: ["5672:5672", "15672:15672"]

  order-service:
    build: ./order-service
    depends_on: [postgres, redis, rabbitmq]
    ports: ["50051:50051", "8081:8081"]

  inventory-service:
    build: ./inventory-service
    depends_on: [postgres, redis]
    ports: ["50052:50052"]

  visit-service:
    build: ./visit-service
    depends_on: [postgres, rabbitmq]
    ports: ["50053:50053"]
```

---

## 9. Testing & QA Strategy

### 9.1 Pola AAA (Arrange-Act-Assert)

```go
func TestCreateOrder_Success(t *testing.T) {
    // Arrange
    mockRepo := &mocks.OrderRepository{}
    mockRepo.On("Save", mock.Anything).Return(nil)
    uc := application.NewCreateOrderUseCase(mockRepo)
    input := application.CreateOrderInput{ /* ... */ }

    // Act
    result, err := uc.Execute(context.Background(), input)

    // Assert
    assert.NoError(t, err)
    assert.Equal(t, "confirmed", result.Status)
    mockRepo.AssertExpectations(t)
}

func TestCreateOrder_ExceedsCreditLimit(t *testing.T) {
    // Arrange: mock store dengan credit_limit rendah, order melebihi limit
    // Act: panggil use case
    // Assert: error 422 dikembalikan, order tidak tersimpan
}
```

**Skenario yang wajib dicover per use case:**
- Happy path (positive case)
- Validasi input gagal (negative case)
- Dependency eksternal gagal/timeout (misal Redis down saat reserve stock)
- Business rule gagal (misal toko melebihi credit limit)
- Race condition (integration test, bukan unit test)

### 9.2 Integration Test

Pakai `testcontainers-go` untuk spin up Postgres/Redis asli dalam container saat test jalan — supaya behavior locking & transaction beneran teruji.

### 9.3 Seeding & Stress Test

- Buat script seeding: 1000+ toko, 100+ produk, 50+ sales rep, order dummy tersebar di banyak wilayah — simulasi kondisi mendekati production (misal distributor dengan ratusan sales rep aktif tiap hari).
- Pakai `k6` atau `hey` untuk load test endpoint kritikal (`CreateOrder`, `ReserveStock`, `SyncBatch`) — ukur latency p95/p99 dan cek konsistensi stok saat concurrent request tinggi dari banyak device sync bersamaan.

---

## 10. Git & GitHub Workflow

### 10.1 Branch Utama
- `main` — production-ready
- `develop` — integrasi seluruh fase yang sudah direview & dipahami

### 10.2 Branch Per Fase

| Branch | Isi |
|---|---|
| `phase-0/pilot-setup-and-endpoint` | Docker compose infra + struktur hexagonal + endpoint percontohan (`CreateOrder`) lengkap dengan test |
| `phase-1/auth-and-staff-management` | Login, JWT, RBAC, territory & store assignment |
| `phase-2/visit-and-checkin` | Visit check-in/checkout dengan geolocation |
| `phase-3/order-and-product-core` | CRUD order & product (Postgres) |
| `phase-4/inventory-and-reservation-lock` | Redis reservation lock, stock mutation, multi-warehouse |
| `phase-5/outbox-and-warehouse-events` | Outbox pattern, RabbitMQ, warehouse notifikasi order masuk |
| `phase-6/offline-field-client` | React Native (+ `react-native-web`) + SQLite + ULID + sync endpoint |
| `phase-6b/admin-dashboard-web` | Dashboard React web murni untuk supervisor/owner |
| `phase-7/mongodb-catalog-and-reporting` | Product catalog fleksibel, laporan per wilayah |
| `phase-8/payment-collection` | Pencatatan pembayaran, idempotency |
| `phase-9/observability-and-stress-test` | OpenTelemetry tracing + seeding/load test |
| `phase-10/ai-credit-risk-engine` | Python AI service + gRPC contract + ML/heuristic credit risk scoring |
| `phase-11/multi-tier-approval-audit-trail` | Multi-tier approval workflow (Auto < 10M, Supervisor 10M-50M, Owner > 50M) + Immutable Audit Trail |
| `phase-12/omnichannel-notification-service` | NestJS microservice via RabbitMQ (WhatsApp, Telegram Bot, SMTP) + Dead Letter Queue (DLQ) |

### 10.3 Standar Commit — Conventional Commits

```
feat: tambah endpoint CreateOrder di order-service
fix: perbaiki race condition saat reserve stock bersamaan dari 2 sales rep
test: tambah unit test AAA untuk SyncOfflineData
docs: update PRD bagian ERD
refactor: pindahkan validasi credit limit ke domain layer
chore: update docker-compose untuk tambah healthcheck
```

### 10.4 Review Checklist Sebelum Merge ke `develop`

- [ ] Semua unit test & integration test lulus (`go test ./...`)
- [ ] Struktur folder mengikuti pola hexagonal yang disepakati
- [ ] Tidak ada modul yang saling import struct konkret antar boundary
- [ ] Kamu (bukan AI) bisa jelaskan ulang alur & keputusan teknis fase ini tanpa buka catatan
- [ ] Docker compose jalan bersih dari kondisi `docker-compose down -v` (fresh start)
- [ ] Commit message mengikuti Conventional Commits

---

## 11. Fase Implementasi Bertahap

### Fase 0 — Pilot: Setup & 1 Endpoint Percontohan
**Scope:** Docker compose (Postgres, Redis, MongoDB, RabbitMQ), struktur folder hexagonal `order-service`, endpoint `CreateOrder` end-to-end (gRPC + Postgres, tanpa reservation lock dulu), unit test AAA.
**Goal review:** Paham *kenapa* struktur foldernya begitu, dan bisa jelaskan alur request dari gRPC call sampai tersimpan di DB.

### Fase 1 — Auth & Staff Management
**Scope:** Login JWT, middleware RBAC (sales_rep/warehouse_staff/supervisor/owner), tabel `staff`, `territory`, assignment `store` ke sales rep.
**Goal review:** Paham alur JWT verification & bagaimana role-based middleware bekerja.

### Fase 2 — Visit & Check-in
**Scope:** Endpoint checkin/checkout kunjungan dengan geolocation, tersimpan lokal dulu (simulasi offline), tabel `visit`.
**Goal review:** Paham kenapa `checkin_lat/lng` disimpan sebagai bukti kunjungan, dan bagaimana visit dikaitkan ke order.

### Fase 3 — Order & Product Core
**Scope:** CRUD order lengkap, tabel `order_item`, relasi ke `product`.
**Goal review:** Paham struktur relasi data dan kenapa `price_at_order` disimpan terpisah dari `product.base_price` (snapshot harga).

### Fase 4 — Inventory & Reservation Lock
**Scope:** `inventory-service` terpisah, Redis reservation lock dengan TTL, `stock_mutation` audit trail, dukungan multi-warehouse, komunikasi `order-service` ↔ `inventory-service` via gRPC.
**Goal review:** Paham kenapa reservasi butuh TTL dan apa yang terjadi kalau reservasi expired tanpa dikonfirmasi warehouse.

### Fase 5 — Outbox Pattern & Warehouse Events
**Scope:** Tabel `outbox_event`, worker publisher ke RabbitMQ, notifikasi real-time ke admin gudang saat order baru masuk.
**Goal review:** Paham kenapa outbox pattern mencegah event hilang dibanding publish langsung setelah commit.

### Fase 6 — Offline-First Field Client (Mobile + Web via `react-native-web`)
**Scope:** React Native + Expo dengan target build mobile *dan* web (`react-native-web`), `expo-sqlite` untuk offline storage (native di mobile, WASM di web), ULID generation, deteksi online/offline, cache rute kunjungan harian, store-and-forward sync ke `/api/v1/sync/batch`, UI penanganan konflik. Sebagai bagian dari fase ini, verifikasi performa list toko/produk di build web (target: lancar untuk skala puluhan-ratusan item per rep, sesuai kondisi realistis).
**Goal review:** Paham alur sync dan strategi resolusi konflik yang dipakai (khususnya kalau dua sales rep entri order ke toko sama), serta paham trade-off performa `react-native-web` dibanding native dan kenapa itu acceptable untuk use case ini.

### Fase 6b — Dashboard Admin/Reporting (React Web Murni)
**Scope:** Aplikasi React web terpisah (bukan lewat `react-native-web`) untuk supervisor & owner — lihat laporan penjualan per wilayah, grafik produk terlaris, approve order bernilai besar. Dibangun standalone karena kebutuhan chart/visualisasi lebih kompleks dan target penggunanya eksklusif desktop.
**Goal review:** Paham alasan arsitektur kenapa dashboard ini dipisah dari core app RN, bukan digabung dalam satu codebase.

### Fase 7 — MongoDB Product Catalog & Reporting
**Scope:** Collection `product_catalog` (varian kemasan, promo aktif), job/worker generate `sales_report_by_territory`, endpoint laporan.
**Goal review:** Paham kenapa data laporan didenormalisasi terpisah dari data transaksional.

### Fase 8 — Payment/Collection Tracking
**Scope:** Endpoint pencatatan pembayaran/piutang toko, idempotency key untuk mencegah dobel catat.
**Goal review:** Paham ulang pattern idempotency dalam konteks berbeda (collection lapangan, bukan payment gateway digital).

### Fase 9 — Observability & Stress Test
**Scope:** OpenTelemetry tracing lintas service, seeding 1000+ data, load test dengan k6, analisa hasil (latency, konsistensi stok saat concurrent sync).
**Goal review:** Paham cara baca trace untuk debug latency, dan bisa interpretasi hasil load test.

### Fase 10 — AI Store Credit Risk Engine (Python gRPC Microservice & Polyglot Architecture)
**Scope:**
- Microservice baru `ai-service/` dibangun dengan **Python 3** (menggunakan library `grpcio`, `grpcio-tools`, dan data analytics/heuristik).
- Pembuatan kontrak gRPC Protocol Buffers: `proto/ai/v1/ai_service.proto` dengan method `EvaluateCreditRisk(EvaluateCreditRiskRequest) returns (EvaluateCreditRiskResponse)`.
- Logika Risk Scoring di Python: Menganalisa parameter toko di PostgreSQL:
  1. Rasio penggunaan kredit (`used_credit / credit_limit`).
  2. Riwayat keterlambatan bayar (`average_overdue_days` dari tabel `payment` dan `order`).
  3. Frekuensi order & keaktifan toko.
  4. Menghasilkan skor risiko (0–100), tingkatan risiko (`LOW`, `MEDIUM`, `HIGH`), dan keputusan otomatis (`APPROVE`, `SUPERVISOR_APPROVAL_REQUIRED`, `FORCE_COD`).
- Implementasi Outbound gRPC Client di `order-service` (Go): Sebelum order bertempo disetujui, `order-service` memanggil `ai-service` via gRPC di port `50053`.
- Integrasi Distributed Tracing (OpenTelemetry): Menghubungkan trace context Go ↔ Python sehingga grafik di Jaeger UI menampilkan alur transaksi lengkap melintasi 3 microservice polyglot (`order-service` Go → `ai-service` Python → `inventory-service` Go).
- Penambahan service `ai-service` ke `docker-compose.yml`.
**Goal review:** Memahami arsitektur *Polyglot Microservices*, cara Go dan Python berkomunikasi melalui kontrak biner gRPC yang ketat, dan bagaimana AI/Machine Learning dimanfaatkan secara konkret untuk memitigasi risiko kredit macet (*Bad Debt*) pada industri distribusi FMCG.

### Fase 11 — Multi-Tier Approval Workflow & Immutable Audit Trail (Procurement & Enterprise Governance)
**Scope:**
- **Aturan Approval Berjenjang (Multi-Tier Approval)**:
  1. **Tier 0 (Auto-Approve)**: Order `< Rp 10.000.000` dengan hasil evaluasi AI Credit Risk `APPROVE` otomatis langsung berstatus `confirmed` tanpa intervensi manual.
  2. **Tier 1 (Area Supervisor Approval)**: Order antara `Rp 10.000.000` s/d `Rp 50.000.000` (atau berisiko `MEDIUM`) memerlukan verifikasi dan approval tunggal oleh Area Supervisor.
  3. **Tier 2 (Two-Eye Principle / Distributor Owner Escalation)**: Order `> Rp 50.000.000` atau berisiko `HIGH`/over-limit memerlukan 2 tahap persetujuan:
     - Tahap 1: Supervisor menelaah kondisi lapangan dan melakukan *Endorse/Escalate*. Status order berubah dari `pending_supervisor` ke `pending_owner`.
     - Tahap 2: Distributor Owner memberikan otorisasi finansial final (*Executive Sign-Off*). Status order berubah menjadi `confirmed`.
  4. **Rejection Governance**: Supervisor atau Owner dapat menolak order (`POST /api/v1/orders/:id/reject`) dengan kewajiban mengisi alasan (*mandatory reason*). Status berubah menjadi `cancelled`.
- **Tabel Database & Immutabilitas**:
  - Tabel `order_audit_trail`: mencatat `order_id`, `actor_id`, `actor_name`, `actor_role`, `action`, `previous_state`, `new_state`, `reason`, `metadata`, `created_at`.
  - Kolom baru pada tabel `order`: `approval_tier`, `current_approval_level`, `rejection_reason`.
  - Bersifat *append-only* (tidak boleh diedit/dihapus) untuk kepatuhan audit finansial (*SOX / Enterprise Internal Audit Compliance*).
- **Endpoint API di `order-service`**:
  - `POST /api/v1/orders/:id/approve` (mendukung otorisasi multi-tier & pencatatan audit log otomatis).
  - `POST /api/v1/orders/:id/reject` (pembatalan order dengan kewajiban input alasan).
  - `GET /api/v1/orders/:id/audit-trail` (mengambil linimasa kronologis audit trail suatu pesanan).
- **Antarmuka Pengguna di `admin-dashboard`**:
  - Badge tingkat approval di tabel: `Auto-Approved (Tier 0)`, `Needs Supervisor Review (Tier 1)`, `Needs Owner Authorization (Tier 2)`, `Rejected`.
  - Modal dialog konfirmasi approve & reject dengan validasi alasan.
  - Komponen **Interactive Audit Trail Timeline** pada drawer detail order (menampilkan runtutan: dibuat oleh siapa, evaluasi AI credit risk, verifikasi supervisor, hingga otorisasi final owner).
  - Queue khusus **Tier-2 Executive Approvals** di tab *Executive Financials* untuk memudahkan Owner mengeksekusi order bernilai besar dalam 1-klik.
**Goal review:** Memahami prinsip *Separation of Duties (SoD)*, *Two-Eye Principle*, dan bagaimana merancang sistem transaksional enterprise yang aman terhadap penipuan (*fraud-resistant*), auditable, serta patuh pada tata kelola pengadaan (*procurement governance*).

### Fase 12 — Omnichannel Notification Service (NestJS Microservice & Event-Driven Resilience)
**Scope:**
- **Microservice Baru `notification-service/`**:
  - Dibangun dengan **NestJS 10+** dan **TypeScript** menggunakan modul resmi `@nestjs/microservices`.
  - Berlangganan ke RabbitMQ topic exchange `routeforce.events` dengan antrean durable `routeforce.notifications`.
- **Topik Event yang Dikonsumsi**:
  1. `order.confirmed`: Mengirim notifikasi WhatsApp dan link unduh faktur PDF ke pemilik outlet / toko.
  2. `order.rejected`: Mengirim notifikasi alasan penolakan ke sales rep pembuat pesanan.
  3. `invoice.regenerate`: Mengirim pembaruan faktur resmi setelah ada koreksi data transaksi.
  4. `credit_risk.high`: Mengirim alert darurat ke grup Telegram Owner/Supervisor untuk pesanan yang membutuhkan intervensi mendesak.
- **Pola Multi-Kanal & Ketahanan (Omnichannel & Resiliency)**:
  - Channel Adapters: WhatsApp (Mock Provider dengan logger informatif untuk dev), Telegram Bot API, dan SMTP (Nodemailer).
  - Template Engine: Handlebars untuk rendering format pesan dinamis berbahasa Indonesia profesional.
  - Manual ACK & Dead Letter Exchange (DLX): Menjamin pesan tidak hilang jika provider eksternal mengalami gangguan.
- **Integrasi Docker Compose**:
  - Service terdaftar di `docker-compose.yml` dengan healthcheck HTTP `/healthz`.
**Goal review:** Memahami penerapan *Polyglot Microservices* (Go + Python + NestJS), pemisahan *I/O side-effects* dari database transaksional, serta manajemen kegagalan event pihak ketiga menggunakan antrean *Dead Letter Queue (DLQ)*.

---

## 12. Definition of Done (Project Level)

Project dianggap selesai sebagai portfolio kalau:
- Semua 14 fase (0–12, termasuk 6b) merged ke `develop` dan `main`
- README lengkap dengan diagram arsitektur & cara menjalankan (`docker-compose up`)
- Bisa didemokan end-to-end: sales rep checkin offline (mobile & web build) → buat order offline → sync → evaluasi risiko kredit oleh AI Python via gRPC → reservasi stok gudang via gRPC → multi-tier approval workflow & audit trail logging → notifikasi omnichannel via NestJS & RabbitMQ → notifikasi ke admin gudang via RabbitMQ → laporan & audit timeline muncul di dashboard web terpisah
- Test coverage untuk use case kritikal (order, reservation, collection, AI risk evaluation, multi-tier approval, notification consumer) minimal AAA positive+negative case
- Kamu bisa menjelaskan setiap keputusan arsitektur tanpa perlu baca ulang kode
