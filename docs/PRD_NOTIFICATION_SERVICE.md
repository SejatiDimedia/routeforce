# PRD: Omnichannel Notification Service via RabbitMQ & NestJS

**Versi:** 1.0  
**Tanggal:** 21 Oktober 2026  
**Status:** Ready for Implementation  
**Branch Target:** `phase-12/omnichannel-notification-service`  
**Teknologi:** NestJS 10+, TypeScript, RabbitMQ (`@nestjs/microservices`), Handlebars, Nodemailer, Telegram Bot API  

---

## 1. Latar Belakang & Tujuan (Background & Objectives)

### 1.1 Latar Belakang
Dalam ekosistem distribusi FMCG RouteForce, transaksi bisnis melibatkan banyak pihak berkepentingan (*stakeholders*):
1. **Pemilik Toko / Outlet**: Membutuhkan konfirmasi bahwa pesanan mereka telah disetujui, rincian barang yang akan dikirim, serta tautan unduhan faktur resmi (*invoice PDF*).
2. **Field Sales Rep**: Memerlukan pemberitahuan cepat di lapangan jika pesanannya disetujui, ditolak oleh supervisor (beserta alasannya), atau ditahan karena batas kredit toko terlampaui.
3. **Supervisor & Distributor Owner**: Memerlukan peringatan darurat (*urgent executive alert*) ketika pesanan bernilai tinggi (> Rp 50.000.000 / Tier 2) atau pesanan dengan skor risiko kredit `HIGH` memerlukan otorisasi mendesak.

Sebelumnya, sistem inti (`order-service`) hanya menangani perubahan status di database dan generasi berkas PDF internal. Jika integrasi komunikasi pihak ketiga (WhatsApp gateway, SMTP email, Telegram API) ditaruh di dalam `order-service`, hal ini menimbulkan risiko:
- **I/O Blocking & Latency**: Kegagalan atau kelambatan jaringan vendor eksternal dapat memperlambat transaksi pesanan inti.
- **Tight Coupling**: Perubahan format pesan, penambahan channel baru, atau rotasi kredensial API komunikasi mengharuskan deploy ulang service transaksional.

### 1.2 Tujuan
1. **Pemisahan Tanggung Jawab (Separation of Concerns)**: Mengisolasi seluruh *side-effects* notifikasi ke dalam microservice independen (`notification-service`) yang sepenuhnya digerakkan oleh event (*event-driven*).
2. **Implementasi Polyglot Architecture**: Menggunakan **NestJS (TypeScript)** untuk melengkapi ekosistem mikroservis RouteForce (Go untuk core transaksional dan reservasi inventaris, Python untuk AI scoring, dan NestJS untuk I/O integration).
3. **Resilience & Fault Tolerance**: Menerapkan pola konsumsi antrean RabbitMQ dengan *Dead Letter Exchange (DLX)* dan *exponential retry backoff* agar pesan tidak hilang saat vendor penyedia komunikasi sedang mengalami gangguan (*rate-limited* atau *down*).
4. **Dukungan Multi-Kanal (Omnichannel Delivery)**:
   - **WhatsApp**: Notifikasi invoice dan konfirmasi order ke pemilik outlet.
   - **Telegram Bot**: Alert real-time ke manajemen/owner untuk pesanan Tier-2 dan anomali risiko tinggi.
   - **Email (SMTP)**: Rekapitulasi dokumen resmi dan bukti persetujuan pengadaan.

---

## 2. Arsitektur & Alur Kerja (End-to-End Workflow)

```
[order-service (Go)]
        │
        ├──► Menghasilkan Transaksi (Approval, Rejection, Re-generation, Payment)
        └──► Transactional Outbox Worker menerbitkan event ke Exchange 'routeforce.events'
                      │
                      ▼
         [RabbitMQ Topic Exchange: 'routeforce.events']
                      │
                      ├──► Routing Key: 'order.confirmed'
                      ├──► Routing Key: 'order.rejected'
                      ├──► Routing Key: 'invoice.regenerate'
                      ├──► Routing Key: 'credit_risk.high'
                      └──► Routing Key: 'payment.collected'
                      │
                      ▼
       [Queue: 'routeforce.notifications' (Durable)]
                      │
                      ▼
[notification-service (NestJS Microservice)]
        │
        ├──► 1. Event Dispatcher & Message Validator (DTO validation)
        ├──► 2. Template Rendering Engine (Handlebars)
        ├──► 3. Channel Orchestrator:
        │       ├── Channel A: WhatsApp Gateway Adapter (Mock / Fonnte / Wablas)
        │       ├── Channel B: Telegram Bot API Adapter (Executive Escalation)
        │       └── Channel C: SMTP / Nodemailer Adapter (Official Email Digest)
        ├──► 4. Catat Log Status Pengiriman (SENT / FAILED)
        └──► 5. Manual ACK ke RabbitMQ Broker
                      │
           (Jika Provider Gagal / Error)
                      ▼
         [Retry Policy & Dead Letter Queue (DLQ)]
         'routeforce.notifications.dlq'
```

---

## 3. Spesifikasi Event & Kontrak Data

`notification-service` berlangganan (*bind*) ke exchange `routeforce.events` dengan topik-topik berikut:

### 3.1 Event: `order.confirmed`
- **Pemicu**: Order disetujui (Tier 0 otomatis, Tier 1 supervisor, atau Tier 2 owner).
- **Target Kanal**: WhatsApp Pemilik Toko & Email Sales Rep.
- **Payload**:
```json
{
  "order_id": "01M5EP0YB2TTE97T0CRQQYSJ32",
  "store_id": "store-uuid-001",
  "store_name": "Toko Sinar Jaya",
  "phone": "081234567890",
  "email": "owner.sinarjaya@example.com",
  "total_amount": 12500000,
  "approved_by": "Siti Supervisor",
  "approval_tier": "TIER_1_SUPERVISOR",
  "invoice_url": "/api/v1/orders/01M5EP0YB2TTE97T0CRQQYSJ32/invoice/download",
  "timestamp": "2026-10-21T07:54:49Z"
}
```
- **Output Pesan (WhatsApp)**:
  > *"Halo Toko Sinar Jaya, pesanan Anda #01M5EP0YB2TTE97T0CRQQYSJ32 senilai Rp 12.500.000 telah disetujui oleh Siti Supervisor. Faktur resmi dapat diunduh di tautan: http://localhost:8081/api/v1/orders/01M5EP0YB2TTE97T0CRQQYSJ32/invoice/download. Terima kasih telah bermitra dengan RouteForce."*

---

### 3.2 Event: `order.rejected`
- **Pemicu**: Supervisor atau Owner menolak pesanan (`POST /api/v1/orders/:id/reject`).
- **Target Kanal**: WhatsApp & Email Sales Rep terkait.
- **Payload**:
```json
{
  "order_id": "01M5EP0YB2TTE97T0CRQQYSJ32",
  "store_name": "Toko Sinar Jaya",
  "sales_rep_id": "sales-uuid-001",
  "sales_rep_name": "Rudi Sales Rep",
  "sales_rep_phone": "081298765432",
  "rejected_by": "Budi Distributor Owner",
  "rejection_reason": "Batas kredit toko belum dilunasi dari faktur bulan lalu",
  "timestamp": "2026-10-21T08:15:00Z"
}
```
- **Output Pesan (WhatsApp / Notifikasi)**:
  > *"Perhatian Rudi Sales Rep, pesanan Anda untuk Toko Sinar Jaya (#01M5EP0YB2TTE97T0CRQQYSJ32) DITOLAK oleh Budi Distributor Owner. Alasan penolakan: 'Batas kredit toko belum dilunasi dari faktur bulan lalu'. Harap lakukan tindak lanjut penagihan."*

---

### 3.3 Event: `credit_risk.high` atau `order.escalated.tier2`
- **Pemicu**: Pesanan bernilai > Rp 50.000.000 atau hasil evaluasi AI Credit Risk tergolong `HIGH`.
- **Target Kanal**: Telegram Group Manajemen / Channel Owner.
- **Payload**:
```json
{
  "order_id": "01M5EP0YB2TTE97T0CRQQYSJ32",
  "store_name": "Toko Makmur Sentosa",
  "total_amount": 75000000,
  "risk_score": 82,
  "risk_level": "HIGH",
  "requires_action": "EXECUTIVE_SIGN_OFF",
  "timestamp": "2026-10-21T08:20:00Z"
}
```
- **Output Pesan (Telegram Markdown)**:
  > *🚨 **[URGENT APPROVAL REQUIRED]**  
  > Order ID: `#01M5EP0YB2TTE97T0CRQQYSJ32`  
  > Outlet: **Toko Makmur Sentosa**  
  > Nilai Transaksi: **Rp 75.000.000** (Tier 2 Owner Escalation)  
  > AI Risk Score: **82 (HIGH RISK)**  
  > Mohon Distributor Owner segera meninjau di RouteForce Console: http://localhost:3000/orders*

---

### 3.4 Event: `invoice.regenerate`
- **Pemicu**: Supervisor/Owner meminta pembuatan ulang berkas faktur karena koreksi transaksi.
- **Target Kanal**: WhatsApp Pemilik Toko & Supervisor.
- **Output Pesan**:
  > *"Pemberitahuan: Faktur untuk pesanan #01M5EP0YB2TTE97T0CRQQYSJ32 telah berhasil diperbarui. Silakan unduh versi terkini di: http://localhost:8081/api/v1/orders/01M5EP0YB2TTE97T0CRQQYSJ32/invoice/download."*

---

## 4. Struktur Modul & Desain Internal NestJS

```
notification-service/
├── src/
│   ├── modules/
│   │   ├── consumers/                  # RabbitMQ Controllers
│   │   │   ├── order-event.consumer.ts # Menangani order.confirmed, order.rejected
│   │   │   ├── invoice-event.consumer.ts# Menangani invoice.regenerate
│   │   │   └── risk-event.consumer.ts   # Menangani credit_risk.high
│   │   ├── channels/                   # Adaptor Pengiriman Multi-Kanal
│   │   │   ├── whatsapp/
│   │   │   │   ├── whatsapp.service.ts # Adapter API WhatsApp (Mock & Provider)
│   │   │   │   └── whatsapp.interface.ts
│   │   │   ├── telegram/
│   │   │   │   ├── telegram.service.ts # Adapter Bot API Telegram
│   │   │   │   └── telegram.interface.ts
│   │   │   └── email/
│   │   │       ├── email.service.ts    # Adapter Nodemailer / SMTP
│   │   │       └── email.interface.ts
│   │   ├── templates/                  # Template Generator & Localized Strings
│   │   │   ├── template.service.ts     # Handlebars renderer
│   │   │   └── templates/
│   │   │       ├── order-confirmed.hbs
│   │   │       ├── order-rejected.hbs
│   │   │       └── risk-alert.hbs
│   │   └── audit/                      # Delivery Log & Idempotency
│   │       ├── notification-log.service.ts
│   │       └── notification-log.schema.ts
│   ├── config/
│   │   ├── configuration.ts            # Environment schema & validation
│   │   └── rabbitmq.config.ts          # RabbitMQ transport & queue options
│   ├── app.module.ts
│   └── main.ts                         # Bootstrap Hybrid App (HTTP Healthz + RMQ)
├── test/
│   ├── consumer.spec.ts
│   └── template.spec.ts
├── Dockerfile
├── package.json
├── tsconfig.json
└── nest-cli.json
```

---

## 5. Reliability, Retry & Dead Letter Queue (DLQ)

Untuk menjamin keandalan pengiriman tanpa kehilangan data:
1. **Manual Acknowledgement (`noAck: false`)**:
   - Pesan di-ACK hanya setelah minimal satu channel pengiriman berhasil diproses atau dinyatakan dilewati secara valid.
2. **Dead Letter Exchange (`x-dead-letter-exchange`)**:
   - Jika terjadi kegagalan jaringan fatal (misalnya WhatsApp gateway return `503 Service Unavailable`), pesan di-*NACK* dengan `requeue: false`.
   - RabbitMQ secara otomatis mengalirkan pesan ke `routeforce.notifications.dlq` untuk analisis tim support atau retry berkala.
3. **Idempotency Key Pengiriman**:
   - Setiap pengiriman mencatat `message_id` (kombinasi `event_type + order_id + action`) di memori / Redis / database log untuk mencegah pengiriman pesan ganda jika terjadi requeue dari broker.

---

## 6. Integrasi Lingkungan (Environment & Docker Compose)

### 6.1 Environment Variables (`.env`)
```env
# Notification Service Config
NOTIFICATION_SERVICE_PORT=3002
RABBITMQ_URL=amqp://guest:guest@localhost:5672/

# Delivery Channels Config
WHATSAPP_PROVIDER=mock          # 'mock' untuk dev/test, 'fonnte' / 'wablas' untuk prod
WHATSAPP_API_KEY=dummy_wa_key
WHATSAPP_ENDPOINT=https://api.whatsapp-provider.local/send

TELEGRAM_ENABLED=true
TELEGRAM_BOT_TOKEN=dummy_telegram_bot_token
TELEGRAM_ALERT_CHAT_ID=-1001234567890

SMTP_HOST=localhost
SMTP_PORT=1025                  # MailHog / Mailpit untuk testing lokal
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM="RouteForce Distribution <notifications@routeforce.local>"
```

### 6.2 Konfigurasi Docker Compose
Service baru `notification-service` ditambahkan ke `docker-compose.yml`:
- Menggunakan base image `node:20-alpine`.
- Bergantung pada ketersediaan `rabbitmq` (`condition: service_healthy`).
- Menyediakan endpoint healthcheck HTTP pada port `3002` (`/healthz`).

---

## 7. Rencana Pengujian (Test Strategy)

1. **Unit Testing**:
   - Memvalidasi kompilasi template pesan Handlebars dengan data placeholder.
   - Memvalidasi DTO parsing payload event dari RabbitMQ.
2. **Integration Testing (E2E)**:
   - Menjalankan skrip pengujian `test_notification_flow.sh`:
     1. Melakukan approval order via `POST /api/v1/orders/:id/approve` di `order-service`.
     2. Memverifikasi event `order.confirmed` diterima oleh `notification-service`.
     3. Memverifikasi log konsol menampilkan payload pesan WhatsApp yang siap dikirim.
     4. Menolak order via `POST /api/v1/orders/:id/reject` dan memverifikasi notifikasi penolakan tercetak lengkap dengan alasan penolakan.
3. **Resilience Testing**:
   - Mematikan simulasi provider eksternal untuk memastikan pesan dialihkan ke Dead Letter Queue (DLQ) tanpa *crash*.

---

## 8. Definition of Done (DoD)

Fase ini dinyatakan selesai jika:
- [ ] Folder `notification-service` terpasang dengan NestJS 10 dan TypeScript bersih tanpa compile error.
- [ ] Berhasil terhubung ke RabbitMQ `routeforce.events` dan mengonsumsi topik `order.confirmed`, `order.rejected`, `invoice.regenerate`, serta `credit_risk.high`.
- [ ] Tersedia channel adapter WhatsApp (dengan mock logger yang informatif untuk development lokal), Telegram Bot, dan Email SMTP.
- [ ] Seluruh format pesan menggunakan tata bahasa Indonesia profesional yang rapi, mencantumkan tautan dokumen faktur dan alasan penolakan.
- [ ] Service terdaftar di `docker-compose.yml` dan lulus uji skrip end-to-end.
- [ ] Dokumentasi arsitektur dan panduan pengujian terupdate di `PRD.md` dan `README.md`.
