# Detail Proyek: Arsitektur Sistem Terdistribusi RouteForce

Dokumen ini merangkum keputusan arsitektur, strategi penanganan konkurensi, keandalan sistem pesan (*messaging reliability*), dan hasil pengujian teknis pada platform RouteForce. Untuk konteks bisnis dan masalah operasional di lapangan, silakan merujuk pada dokumen Ringkasan.

---

## 1. Peran & Lingkup

- **Peran**: Fullstack & Systems Engineer, proyek portofolio senior untuk rekayasa sistem transaksional skala tinggi.
- **Bentuk Tim**: Pengembang tunggal (*solo engineer*, commit author: `SejatiDimedia`).
- **Inspirasi Proyek**: Diinisiasi dari bedah spesifikasi kebutuhan nyata (*real business requirements*) sistem *Sales Force Automation* (SFA) dan *Route-to-Market* di industri FMCG.
- **Lingkup Pengerjaan**:
  - Desain arsitektur heksagonal dan skema basis data relasional serta dokumen.
  - Pengembangan core transactional microservice (`order-service`) berbasis Go Fiber v2.
  - Pengembangan service manajemen inventaris gudang berbasis gRPC dengan Redis distributed lock (`inventory-service`).
  - Pengembangan engine evaluasi risiko kredit gerai berbasis Python gRPC (`ai-service`).
  - Pengembangan service pengiriman notifikasi omnichannel berbasis NestJS dan RabbitMQ (`notification-service`).
  - Implementasi keandalan pengiriman pesan dengan *Transactional Outbox Pattern*, *Centralized Dead Letter Exchange* (DLX), *Dead Letter Queue* (DLQ), dan *Smart Progressive Retry (Exponential Backoff)*.
  - Implementasi PWA lapangan offline-first (`field-client`) dan web dashboard analitik desktop (`admin-dashboard`).
  - Orkestrasi kontainer Docker Compose, instrumentasi OpenTelemetry/Jaeger, dan automasi CI GitHub Actions.

---

## 2. Arsitektur

### Diagram Alur Komponen Sistem

```mermaid
graph TD
    subgraph Klien["Lapisan Klien"]
        AdminWeb["Admin & Supervisor Portal<br/>(React 18 + Vite :3000)"]
        FieldPWA["Field Client PWA<br/>(React 18 + react-native-web :3001)"]
    end

    subgraph LayananMikro["Lapisan Microservices"]
        OrderSvc["order-service (:8081 REST / :50051 gRPC)<br/>Go Fiber v2 | Hexagonal Architecture<br/>Auth, Store, Visit, Order, Outbox & Invoice Worker"]
        InvSvc["inventory-service (:8082 REST / :50052 gRPC)<br/>Go gRPC | Redis Mutex | Stock Mutation"]
        AISvc["ai-service (:50053 gRPC)<br/>Python 3.11 | Credit Risk Scoring Engine"]
        NotifSvc["notification-service (:3002 HTTP)<br/>NestJS 10 + TypeScript | RabbitMQ Consumer"]
    end

    subgraph DataInfrastruktur["Lapisan Data & Infrastruktur"]
        Postgres[("PostgreSQL 16<br/>Database Transaksional Utama<br/>(Orders, Visits, Outbox, Invoices)")]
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

### Tanggung Jawab Komponen

- **`order-service`**:
  - Mengelola autentikasi JWT dan kontrol akses berbasis peran (Admin, Supervisor, Sales Rep, Warehouse).
  - Mengelola master data wilayah, toko, kunjungan sales, dan siklus hidup pesanan.
  - Memverifikasi absensi kunjungan dengan menghitung jarak formula Haversine terhadap koordinat GPS toko terdaftar (*Geofencing Audit Guard*).
  - Menerima muatan batch transaksi offline lewat rute `/api/v1/sync/batch` dengan respons HTTP 207 Multi-Status.
  - Menjalankan alur persetujuan bertingkat (*Multi-Tier Approval*) serta mencatat riwayat audit *append-only*.
  - Menjalankan background worker *Transactional Outbox* yang menerbitkan event bisnis ke RabbitMQ exchange `routeforce.events`.
  - Mengonsumsi event pesanan lewat `InvoiceConsumer` untuk membuat PDF faktur secara asinkron dengan *Smart Retry* (3x backoff) dan evakuasi kegagalan ke `routeforce.invoices.dlq`.
- **`inventory-service`**:
  - Mengelola stok multi-gudang dan buku mutasi inventaris (`stock_mutation`).
  - Menyediakan endpoint gRPC untuk protokol reservasi dua fase: `ReserveStock`, `ConfirmStock`, dan `ReleaseStock`.
  - Mencegah *race condition* alokasi stok paralel menggunakan distributed mutex Redis berbasis skrip Lua.
  - Menyediakan stream *Server-Sent Events* (SSE) pada `/api/v1/warehouse/events` untuk pembaruan stok gudang langsung.
- **`ai-service`**:
  - Layanan mikro berbasis Python 3.11 yang melayani endpoint gRPC `EvaluateCreditRisk`.
  - Menghitung skor risiko kredit (0–100), tingkat risiko (`LOW`, `MEDIUM`, `HIGH`), dan rekomendasi keputusan (`APPROVE`, `SUPERVISOR_APPROVAL_REQUIRED`, `FORCE_COD`) berdasarkan utilisasi kredit dan riwayat keterlambatan bayar toko.
- **`notification-service`**:
  - Layanan mikro NestJS 10 yang mengonsumsi antrean `routeforce.notifications` dari broker RabbitMQ.
  - Merutekan event bisnis (`order.created`, `order.confirmed`, `order.rejected`, `invoice.regenerate`, `credit_risk.high`) ke berbagai saluran komunikasi.
  - Dilengkapi validasi format *fail-fast*, *progressive retry* pengiriman notifikasi, dan evakuasi kegagalan ke `routeforce.notifications.dlq`.
  - Mengirim email konfirmasi resmi dan tautan faktur via SMTP (Nodemailer ke Mailpit), serta simulasi pesan WhatsApp dan Telegram Bot.
- **`admin-dashboard`**:
  - Dashboard web desktop berbasis React 18, Vite, dan Leaflet untuk tracking rute sales, audit geofence toko, approval order berjenjang, dan pemantauan performa wilayah.
- **`field-client`**:
  - PWA mobile untuk sales rep berbasis React 18 dan `react-native-web` dengan penyimpanan data lokal di browser (IndexedDB), pembuatan ID transaksi offline (ULID), dan deteksi konektivitas jaringan.

---

## 3. Keputusan Teknis & Tantangan

### 3.1 Migrasi HTTP Adapter ke Go Fiber v2
- **Masalah**: Pendekatan awal memakai `net/http.ServeMux` bawaan Go menuntut parsing manual path URL (`strings.Split`), penulisan manual middleware rate limiter/CORS, serta boilerplate decoding JSON yang berulang (`docs/PRD_FIBER_MIGRATION.md`).
- **Keputusan**: Mengganti lapisan HTTP inbound adapter dengan Go Fiber v2, memanfaatkan routing deklaratif, grup rute (`/api/v1`), middleware bawaan (`limiter`, `cors`, `recover`), dan plugin tracing `otelfiber`.
- **Alasan & Trade-off**: Isolasi arsitektur heksagonal memastikan migrasi framework hanya menyentuh lapisan adapter tanpa mengubah Domain atau Use Case logic. Mesin `fasthttp` berorientasi *zero-memory allocation* untuk menangani traffic sinkronisasi tinggi. Trade-off: Mengorbankan kompatibilitas langsung dengan interface standar `http.Handler` Go.
- **Bukti**: Terimplementasi pada `order-service/cmd/main.go` dan `order-service/internal/adapter/inbound/http/`.

### 3.2 Penanganan Stok Paralel: Two-Phase Reservation & Redis Mutex
- **Masalah**: Banyak sales rep memesan produk yang sama secara bersamaan saat stok terbatas, berisiko memicu race condition dan overselling jika hanya mengandalkan pengecekan database biasa.
- **Keputusan**: Menerapkan protokol reservasi stok dua fase (`ReserveStock` -> `ConfirmStock`/`ReleaseStock`) yang diproteksi oleh distributed mutex Redis menggunakan `SETNX` dan validasi token pelepasan berbasis skrip Lua.
- **Alasan & Trade-off**: ID produk diurutkan secara alfabetis (`sort.Slice`) sebelum lock diambil untuk mencegah deadlock antartransaksi multi-item. Masa berlaku lock (TTL) default 900 detik (15 menit) memastikan stok tertahan otomatis kembali bebas jika order batal atau tidak dikonfirmasi. Trade-off: Menambah ketergantungan pada Redis; jika lock gagal didapat setelah 15 kali percobaan (interval retry 40ms), pesanan ditolak.
- **Bukti**: Terimplementasi pada `inventory-service/internal/application/reserve_stock.go` dan `inventory-service/internal/adapter/outbound/redis/lock_manager.go`. Teruji pada skrip k6 `loadtest/stress_stock_race.js`.

### 3.3 Penjaminan Pengiriman Event: Transactional Outbox Pattern
- **Masalah**: Menghindari anomali dual-write di mana mutasi pesanan berhasil tersimpan di database, tetapi publikasi pesan ke RabbitMQ gagal akibat gangguan jaringan atau broker yang mendadak tidak responsif.
- **Keputusan**: Payload event disimpan ke tabel `outbox_event` dalam satu transaksi ACID PostgreSQL bersamaan dengan data pesanan. Background worker melakukan polling berkala setiap 1 detik untuk menerbitkan event pending ke exchange `routeforce.events`.
- **Alasan & Trade-off**: Menjamin pengiriman pesan minimal satu kali (*at-least-once delivery*). Event ditandai gagal jika melampaui 5 kali percobaan. Trade-off: Menghasilkan kondisi eventual consistency yang dibatasi interval polling 1 detik, sehingga consumer pesan wajib bersifat idempoten untuk mengantisipasi potensi duplikasi pengiriman.
- **Bukti**: Terimplementasi pada `order-service/internal/application/outbox_publisher.go` dan skema database `000002_outbox_event.up.sql`.

### 3.4 Resiliensi Antrean Asinkron: Centralized DLX, DLQ, & Smart Retry Backoff
- **Masalah**: Pada sistem event-driven, penanganan error consumer yang naif menimbulkan dua risiko ekstrem: jika pesan gagal di-requeue (`requeue=true`) tanpa batas, antrean akan mengalami *infinite poison pill loop* yang memblokir pesan sehat lainnya dan membakar CPU; sebaliknya jika pesan di-drop atau di-ACK sembarangan, terjadi *silent data loss* (kehilangan data transaksi tanpa jejak).
- **Keputusan**: 
  1. Mengonfigurasi antrean kerja utama (`routeforce.invoice.generation` dan `routeforce.notifications`) dengan argumen `x-dead-letter-exchange: routeforce.dlx` dan routing key spesifik domain (`invoices.dead` dan `notifications.dead`).
  2. Menerapkan pemisahan tipe kegagalan pada consumer:
     - **Permanent / Schema Error** (JSON tidak valid atau `order_id` kosong): Langsung dievakuasi ke DLQ via `msg.Nack(false, false)` (*fail-fast*).
     - **Transient / Server Disruption** (Koneksi PostgreSQL timeout, render PDF sibuk, atau server gateway notifikasi timeout): Menjalankan *Smart Progressive Retry (Exponential Backoff)* hingga 3 kali percobaan (jeda 1 detik, 2 detik) sebelum menyerah dan melempar pesan ke DLQ.
  3. Menyediakan antrean karantina terdedikasi (`routeforce.invoices.dlq` dan `routeforce.notifications.dlq`) di mana RabbitMQ otomatis menempelkan metadata audit forensik `x-death` (alasan penolakan, antrean asal, dan timestamp).
- **Alasan & Trade-off**: Menjamin *Zero Data Loss*, mencegah kemacetan antrean produksi, dan menyediakan jejak audit forensik bagi tim operasional untuk melakukan *replay* pesan via RabbitMQ Shovel begitu service hilir pulih. Trade-off: Menuntut pengelolaan antrean DLQ agar tidak menumpuk tanpa pemantauan (*monitoring/alerting*).
- **Bukti**: Terimplementasi pada `order-service/internal/adapter/inbound/rabbitmq/invoice_consumer.go`, `notification-service/src/consumers/order-event.consumer.ts`, dan diverifikasi penuh pada `order-service/internal/adapter/inbound/rabbitmq/invoice_consumer_test.go`.

### 3.5 Pemisahan Beban Transaksi & Analitik: CQRS Read Model di MongoDB
- **Masalah**: Query agregasi laporan wilayah dan pencarian katalog produk yang fleksibel (promo aktif dan varian kemasan) memperlambat database transaksional PostgreSQL yang menangani order harian.
- **Keputusan**: Mengadopsi pola Command Query Responsibility Segregation (CQRS) dengan memisahkan transaksi ternormalisasi di PostgreSQL 16 dan model pembacaan denormalisasi di MongoDB 7 (`product_catalog` dan `sales_report_by_territory`).
- **Alasan & Trade-off**: Koleksi dokumen MongoDB memungkinkan katalog produk dan laporan performa wilayah dibaca instan tanpa join tabel relasional yang berat. Trade-off: Memerlukan sinkronisasi berkala antara entitas PostgreSQL dan koleksi MongoDB yang bersifat eventually consistent.
- **Bukti**: Terimplementasi pada `order-service/internal/adapter/outbound/mongo/` dan diuji via `scripts/test_mongodb_reporting.sh`.

### 3.6 Operasional Lapangan Offline: Client-Side ULID & HTTP 207 Multi-Status Sync
- **Masalah**: Sales rep beroperasi di area tanpa internet; pembuatan pesanan dan check-in tidak boleh menunggu koordinasi server untuk pembentukan ID, dan kiriman batch data offline tidak boleh gagal total hanya karena satu item bermasalah.
- **Keputusan**: Primary key transaksi (`visit_id` dan `order_id`) dibuat langsung di perangkat klien memakai format ULID 26-karakter Crockford Base32 yang time-sortable. Sinkronisasi batch dikirim ke endpoint `/api/v1/sync/batch` yang merespons dengan status HTTP 207 Multi-Status.
- **Alasan & Trade-off**: ULID memungkinkan entitas lokal saling berelasi di perangkat sebelum sinkronisasi ke server. HTTP 207 memisahkan hasil sinkronisasi sukses (`synced_visits`, `synced_orders`) dari item yang mengalami konflik (`conflicts`) tanpa menggagalkan transaksi lain dalam batch. Trade-off: Memerlukan pencatatan log konflik (`sync_conflict_log`) dan antrean penanganan manual di server.
- **Bukti**: Terimplementasi pada `field-client/src/lib/ulid.js`, `order-service/internal/domain/order.go` (`GenerateULID`), dan `order-service/internal/application/sync_batch.go`.

### 3.7 Microservices Polyglot: Evaluasi Risiko Kredit Toko via Python gRPC
- **Masalah**: Logika analisis kelayakan kredit dan kalkulasi profil toko lebih praktis dikembangkan dengan ekosistem analitik Python, namun harus dipanggil dari alur transaksi Go dengan latensi sangat rendah.
- **Keputusan**: Memisahkan modul evaluasi risiko ke dalam microservice Python 3.11 (`ai-service`) yang berkomunikasi dengan `order-service` melalui kontrak biner gRPC (`ai_service.proto` di port 50053).
- **Alasan & Trade-off**: Kontrak biner Protobuf memastikan tipe data ketat dan serialisasi efisien antarlayanan polyglot. Trade-off: Menambah kompleksitas operasional deployment runtime Python di samping Go dan Node.js pada infrastruktur kontainer.
- **Bukti**: Terimplementasi pada `ai-service/src/server.py`, `order-service/internal/adapter/outbound/ai/ai_client.go`, dan `ai-service/tests/test_risk_scorer.py`.

### 3.8 Tata Kelola Pengadaan: Multi-Tier Approval & Immutable Audit Trail
- **Masalah**: Pesanan bernilai besar atau dari toko dengan risiko kredit tinggi rentan terhadap penyalahgunaan dan piutang macet jika disetujui sepihak tanpa kontrol ganda (*Two-Eye Principle*).
- **Keputusan**: Mengimplementasikan logika otorisasi 3 tingkat:
  - **Tier 0 (Auto-Approve)**: Pesanan < Rp 10.000.000 dengan evaluasi risiko AI aman langsung berstatus `confirmed`.
  - **Tier 1 (Supervisor Review)**: Pesanan Rp 10.000.000–Rp 50.000.000 atau berisiko sedang memerlukan persetujuan tunggal Area Supervisor.
  - **Tier 2 (Owner Escalation)**: Pesanan > Rp 50.000.000 atau berisiko tinggi wajib melalui verifikasi bertahap (Supervisor Endorse -> Final Sign-Off Distributor Owner).
  Seluruh aksi persetujuan, penolakan (dengan alasan wajib), dan eskalasi dicatat ke tabel `order_audit_trail` yang bersifat append-only.
- **Alasan & Trade-off**: Memenuhi tata kelola persetujuan bisnis dan kepatuhan audit internal. Trade-off: Menambah waktu tunggu pemrosesan bagi pesanan bernilai besar karena memerlukan intervensi manual manajemen.
- **Bukti**: Terimplementasi pada `order-service/internal/domain/order.go` (`DetermineApprovalTier`, `Approve`, `Reject`), use case `approve_order.go`, dan skema basis data `000001_init_schema.up.sql`.

---

## 4. Hasil Pengujian & Observabilitas

### Pengujian Beban & Konkurensi (k6)
- **Uji Perebutan Stok Bersamaan (`stress_stock_race.js`)**:
  - Konfigurasi: 100 *virtual users* (VU) melakukan 100 iterasi bersamaan memperebutkan 10 unit produk yang sama.
  - Ambang Batas Pengujian:
    - `race_success_orders`: tepat 10 pesanan berhasil dibuat (HTTP 201).
    - `race_insufficient_stock_orders`: tepat 90 pesanan ditolak dengan HTTP 422 (*insufficient stock*).
    - `race_unexpected_errors`: tepat 0 kesalahan tidak terduga.
- **Uji Beban Sinkronisasi Batch Luring (`stress_sync_batch.js`)**:
  - Konfigurasi: Peningkatan bertahap hingga 40 VU konkruen mengirimkan batch data kunjungan dan pesanan.
  - Ambang Batas SLA: Durasi respons p95 < 800ms, p99 < 1500ms, dengan tingkat keberhasilan `batch_sync_success_rate` > 98%.
- **Uji Beban Pembuatan Pesanan (`stress_create_order.js`)**:
  - Konfigurasi: Lonjakan beban bertahap hingga 50 VU konkruen.
  - Ambang Batas SLA: Durasi respons p95 < 600ms, p99 < 1200ms, dengan tingkat keberhasilan `order_success_rate` > 98%.

### Pengujian Unit, Integrasi & Resiliensi DLQ
- **Backend Go**: Pengujian pola Arrange-Act-Assert (AAA) mencakup Use Case pembuatan pesanan, kalkulasi harga snapshot, masa berlaku sewa stok, otorisasi berjenjang, dan sinkronisasi batch. Seluruh pengujian pada paket `internal/application` dan `internal/domain` berstatus lulus (*PASS*).
- **Pengujian Ketahanan Antrean & DLQ (`invoice_consumer_test.go`)**:
  - `TestInvoiceConsumer_MissingOrderID_RejectsToDLQ`: Memvalidasi skenario payload tanpa `order_id` langsung memicu NACK `requeue=false` (masuk DLQ tanpa retry / *fail-fast*).
  - `TestInvoiceConsumer_OrderNotFound_RejectsToDLQ`: Memvalidasi simulasi kegagalan database memicu 3x progressive retry backoff sebelum melempar NACK `requeue=false` ke DLQ.
  - `TestInvoiceConsumer_ValidOrder_AcksSuccess`: Memvalidasi transaksi normal berhasil membuat invoice PDF di storage dan memicu manual ACK (tidak masuk DLQ).
  - `TestInvoiceConsumer_LiveRabbitMQ_DLQ_Simulation`: Uji integrasi E2E yang menerbitkan *poison pill* ke broker RabbitMQ hidup dan memverifikasi mendaratnya pesan di `routeforce.invoices.dlq` lengkap dengan metadata header `x-death`.
- **Backend Python**: Pengujian unit pytest pada `ai-service/tests/test_risk_scorer.py` memverifikasi penilaian profil toko risiko rendah, risiko tinggi akibat tunggakan pembayaran, dan toko dengan batas kredit nol.
- **Frontend**: Pengujian unit Node.js test runner pada `admin-dashboard` (`test/dashboard.test.js`) memvalidasi kalkulasi ringkasan KPI dan filter pesanan bernilai tinggi; pada `field-client` (`test/sync.test.js`) memvalidasi format leksikografis ULID 26-karakter dan alur antrean luring store-and-forward.
- **Skrip Verifikasi Integrasi Shell**: Tersedia 9 berkas uji integrasi terotomasi di direktori `scripts/`: `test_auth.sh`, `test_visit.sh`, `test_order_core.sh`, `test_inventory_reservation.sh`, `test_outbox_events.sh`, `test_offline_sync.sh`, `test_mongodb_reporting.sh`, `test_invoice_async.sh`, dan `test_admin_dashboard.sh`.

### Observabilitas & Penjejakan Terdistribusi
- **OpenTelemetry SDK**: Terpasang di ketiga service utama (`order-service` via `otelfiber` dan `otelgrpc`; `inventory-service` via `otelgrpc` dan span Redis; `ai-service` via `opentelemetry-instrumentation-grpc`).
- **Jaeger All-in-One**: Menerima data span melalui port OTLP gRPC 4317 dan menyediakan antarmuka penelusuran visual di port 16686 untuk melacak jalur request transaksi yang melintasi Go, Python, dan broker pesan.
- **Korelasi Request**: Header HTTP `X-Trace-Id` diinjeksikan pada respons API untuk menghubungkan log transaksi di sisi pengguna dengan ID jejak (*Trace ID*) pada sistem pemantauan.

---

## 5. Tech Stack

| Lapisan Arsitektur | Teknologi | Fungsi di Proyek |
|---|---|---|
| Core Backend Service | Go 1.25, Go Fiber v2 | API gateway internal, modul autentikasi JWT, manajemen gerai, transaksi pesanan, sinkronisasi luring, worker outbox, dan invoice consumer. |
| Inventory Service | Go 1.25, gRPC, FastHTTP | Manajemen inventaris multi-gudang, penanganan reservasi dua fase, dan penyiaran pembaruan gudang via SSE. |
| AI Credit Engine | Python 3.11, gRPC | Layanan evaluasi kelayakan kredit toko dan penentuan batas risiko gagal bayar sebelum pesanan disetujui. |
| Notification Service | NestJS 10, TypeScript | Konsumsi event RabbitMQ dengan fail-fast validation, smart retry, dan orkestrasi pengiriman email, WhatsApp mock, dan Telegram. |
| Relational Storage | PostgreSQL 16 | Basis data transaksional utama (penyimpanan ACID entitas pesanan, toko, pengguna, outbox event, dan audit trail). |
| Document Database | MongoDB 7 | Penyimpanan denormalisasi untuk katalog produk fleksibel dan pembacaan agregasi laporan penjualan per wilayah (CQRS). |
| Distributed Lock & Cache | Redis 7 | Mekanisme penguncian terdistribusi atomik berbasis skrip Lua dan penahanan alokasi stok sementara (TTL). |
| Message Broker & Reliability | RabbitMQ 3.13 | Pertukaran pesan topic (`routeforce.events`), Centralized Direct DLX (`routeforce.dlx`), dan Dedicated DLQ (`invoices.dlq`, `notifications.dlq`). |
| Document Renderer | gofpdf (Go) | Pembuatan berkas PDF resmi faktur penjualan dan surat jalan secara asinkron di latar belakang. |
| Local Email Testing | Mailpit | Server penampung email lokal untuk menguji keabsahan format HTML faktur tanpa terhubung ke internet publik. |
| Supervisory Web Console | React 18, Vite 6, Leaflet | Konsol manajemen bagi Supervisor dan Owner untuk audit geofence toko, otorisasi bertingkat, dan laporan analitik. |
| Field Sales PWA | React 18, Vite 6, `react-native-web` | Antarmuka tenaga penjual berbasis PWA dengan penyimpanan data lokal di browser dan pembuatan ID transaksi luring (ULID). |
| Distributed Tracing | OpenTelemetry, Jaeger 1.57 | Pengumpulan metrik penjejakan latensi terdistribusi lintas microservices polyglot. |
| Container Orchestration | Docker, Docker Compose | Orkestrasi kontainerisasi 10 layanan aplikasi dan dependensi infrastruktur dalam satu jaringan terisolasi. |
| Load Testing | k6 | Pengujian performa beban konkurensi alokasi stok, pembuatan pesanan, dan sinkronisasi batch. |
| CI Pipeline | GitHub Actions | Eksekusi otomatis linting, uji unit Go, uji pytest Python, dan kompilasi build frontend pada pull request. |

---

## 6. Keterbatasan & Rencana Lanjutan

### Keterbatasan Sistem Saat Ini
- **Instansiasi Redis Tunggal**: Redis masih berjalan sebagai satu instans kontainer dalam Docker Compose, belum mengadopsi topologi Redis Sentinel atau Cluster untuk ketersediaan tinggi (*high availability*).
- **Polling Worker pada Outbox**: Pemindahan event dari basis data ke RabbitMQ mengandalkan polling berkala tabel `outbox_event` setiap 1 detik, belum memanfaatkan penangkapan data perubahan (*Change Data Capture* / CDC) berbasis log transaksi basis data (PostgreSQL WAL).
- **Penyedia Komunikasi Masih Bersifat Mock**: Adapter pengiriman WhatsApp dan Telegram Bot pada `notification-service` masih berupa simulasi pencatatan log internal, belum tersambung ke gateway penyedia komunikasi produksi.
- **Penyimpanan Klien Lapangan Menggunakan Web Storage**: Penyimpanan luring pada `field-client` diimplementasikan menggunakan Web `localStorage`/`IndexedDB` peramban, belum menggunakan mesin SQLite native penuh.
- **Resolusi Konflik Manual**: Konflik sinkronisasi dicatat ke basis data dengan status `manual_review` dan memerlukan penanganan manual penyelia.

### Rencana Lanjutan
- Menerapkan topologi Redis Cluster atau Sentinel guna menjamin ketersediaan tinggi penguncian alokasi stok di lingkungan multi-server.
- Mengintegrasikan Debezium atau pembacaan PostgreSQL Logical Replication (WAL) untuk mempublikasikan outbox event secara real-time tanpa jeda polling database.
- Menyambungkan adapter WhatsApp dan Telegram pada `notification-service` ke penyedia gerbang komunikasi produksi komersial.
- Mengompilasi aplikasi klien lapangan menjadi aplikasi mobile native penuh (Android/iOS) dengan penyimpanan SQLite lokal via runtime mobile.
- Mengembangkan antarmuka otomatisasi Shovel / Replay visual pada konsol supervisor untuk mempercepat penanganan transaksi DLQ.

---

## 7. Pembelajaran

- **Isolasi Arsitektur Heksagonal Terbukti Efektif**: Pemisahan tegas antara logika inti (Use Case & Domain) dan adapter terbukti saat dilakukan migrasi menyeluruh lapisan HTTP dari `net/http` ke Go Fiber v2; seluruh kode proses bisnis, kalkulasi nilai pesanan, dan entitas transaksi tidak mengalami perubahan sama sekali.
- **Pentingnya Membedakan Tipe Error pada Message Queue**: Penanganan kegagalan asinkron menuntut pembedaan tegas antara *permanent error* (seperti data payload rusak yang harus segera di-NACK ke DLQ tanpa retry) dan *transient error* (seperti koneksi database/server sibuk yang memerlukan *smart retry backoff* sebelum dievakuasi ke DLQ).
- **Pentingnya Client-Side ID Generation pada Sistem Luring**: Pada arsitektur luring (*offline-first*), penomoran ID transaksi wajib dibangkitkan di sisi klien menggunakan format yang terurut waktu seperti ULID agar relasi data antar-tabel lokal dapat terbentuk sebelum perangkat terhubung ke server pusat.
- **Koordinasi Microservices Polyglot Menuntut Kontrak Biner yang Ketat**: Penggunaan Go untuk pemrosesan transaksional dan Python untuk evaluasi analitik risiko berjalan lancar karena dijembatani oleh kontrak gRPC Protobuf yang terdefinisi ketat, dengan penelusuran OpenTelemetry lintas bahasa sebagai fondasi pelacakan anomali performa.
