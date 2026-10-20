# PRD: Asynchronous Invoice & Surat Jalan PDF Generation via RabbitMQ

**Versi:** 1.0  
**Tanggal:** 20 Oktober 2026  
**Status:** Ready for Implementation  
**Branch:** `feat/async-invoice-pdf-generation` (Base: `main`)  
**Target Service:** `order-service`  

---

## 1. Latar Belakang & Tujuan (Background & Objectives)

### 1.1 Latar Belakang
Dalam operasional distribusi dan e-procurement B2B, setiap pesanan (*sales order*) yang telah disetujui (*confirmed*) wajib diterbitkan dokumen legal operasional berupa:
1. **Surat Jalan (Delivery Order)**: Dokumen serah terima barang untuk kurir/sopir pengiriman ke toko tujuan.
2. **Faktur Penjualan (Commercial Invoice)**: Dokumen penagihan resmi yang merinci kuantitas barang, snapshot harga satuan saat pemesanan, dan total kewajiban bayar.

Sebelumnya, sistem RouteForce baru mencatat status order `confirmed` tanpa menghasilkan berkas fisik/PDF. Pembuatan dokumen PDF merupakan operasi I/O dan CPU yang berat (*layout rendering, font embedding, filesystem write*). Jika dijalankan secara sinkron pada thread HTTP saat approval, ini akan memperlambat response time API (*high latency*) dan berpotensi menyebabkan timeout.

### 1.2 Tujuan
1. **Non-Blocking Architecture**: Memproses pembuatan dokumen PDF secara asinkron di latar belakang (*background worker*) menggunakan antrean pesan **RabbitMQ**.
2. **Kepatuhan Audit & Arsip Legal**: Menghasilkan file PDF faktur/surat jalan resmi dengan format standar industri (nomor invoice unik, tanggal order, identitas toko, rincian SKU, dan tanda tangan digital/kolom paraf).
3. **Penyimpanan & Aksesibilitas**: Menyimpan berkas PDF di media penyimpanan dan menyediakan endpoint unduh (*download*) aman melalui HTTP Go Fiber (`GET /api/v1/orders/:id/invoice`).
4. **Penerapan Idempotensi & Retry**: Memastikan worker RabbitMQ dapat menangani kegagalan render dengan mekanisme retry dan tidak menghasilkan dokumen duplikat (*idempotent processing*).
5. **Menjaga Clean Hexagonal Architecture**: Seluruh logika bisnis rendering dan repository terisolasi dalam Application dan Adapter layers tanpa mengotori domain inti.

---

## 2. Arsitektur & Alur Kerja (End-to-End Workflow)

```
[Supervisor / Admin Web]
        │
        ▼ POST /api/v1/orders/:id/approve (Go Fiber)
[OrderService: ApproveOrderUseCase]
        │
        ├──► 1. Update Status Order -> 'confirmed'
        ├──► 2. Simpan Outbox Event 'order.confirmed' (1 Transaksi ACID di PostgreSQL)
        └──► 3. Return HTTP 200 OK ke Client (Instant Response)
                     │
                     ▼
[Background Outbox Publisher Worker]
        │
        ▼ Publish payload event ke RabbitMQ Exchange: 'routeforce.events'
          Routing Key: 'order.confirmed'
                     │
                     ▼
[RabbitMQ Topic Queue: 'routeforce.invoice.generate']
                     │
                     ▼
[Invoice Generation Consumer Worker (Go)]
        │
        ├──► 1. Parse Event & Ambil Snapshot Detail Order
        ├──► 2. Generate PDF Surat Jalan & Faktur (Layouting A4)
        ├──► 3. Simpan PDF ke storage lokal: 'storage/invoices/INV-<order_id>.pdf'
        ├──► 4. Update tabel 'order_invoices' (status: 'ready', file_path, generated_at)
        └──► 5. Manual ACK ke RabbitMQ Broker
                     │
                     ▼
[Client Web / Mobile]
        │
        ▼ GET /api/v1/orders/:id/invoice/download (Go Fiber)
[Download PDF File Secara Streaming]
```

---

## 3. Spesifikasi Teknis & Data Schema

### 3.1 Skema Database PostgreSQL (`order_invoices`)
Untuk mencatat riwayat dan status penerbitan dokumen:

```sql
CREATE TABLE IF NOT EXISTS order_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id VARCHAR(26) NOT NULL REFERENCES "order"(id) ON DELETE CASCADE,
    invoice_number VARCHAR(64) NOT NULL UNIQUE,
    file_path VARCHAR(255) NOT NULL,
    file_size_bytes BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'generating', -- 'generating', 'ready', 'failed'
    generated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_order_invoice_order_id UNIQUE(order_id)
);

CREATE INDEX IF NOT EXISTS idx_order_invoices_order_id ON order_invoices(order_id);
CREATE INDEX IF NOT EXISTS idx_order_invoices_invoice_number ON order_invoices(invoice_number);
```

### 3.2 Kontrak Pesan RabbitMQ
* **Exchange:** `routeforce.events` (Topic)
* **Routing Key:** `order.confirmed`
* **Queue:** `routeforce.invoice.generation`
* **Payload Contoh:**
```json
{
  "event_id": "01J8INVGEN001M4F8D6T5P",
  "event_type": "order.confirmed",
  "aggregate_id": "01M5CTYXB4Y9RMFZK2CJ5SME58",
  "timestamp": "2026-10-20T14:45:00Z",
  "payload": {
    "order_id": "01M5CTYXB4Y9RMFZK2CJ5SME58",
    "store_id": "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
    "sales_rep_id": "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
    "total_amount": 375000
  }
}
```

### 3.3 Format Dokumen PDF (Surat Jalan & Faktur)
Menggunakan pustaka Go pure PDF generator (`github.com/jung-kurt/gofpdf`):
* **Ukuran Kertas:** A4 Portrait.
* **Header:** Logo Brand RouteForce, Nomor Invoice (`INV/20261020/<ORDER-ULID>`), Tanggal Pesanan, Tanggal Cetak.
* **Identitas Pihak:** 
  * Pengirim: PT RouteForce Distribusi Presisi.
  * Penerima: Nama Toko, Nama Pemilik, Alamat Lengkap, Wilayah / Territory.
  * Petugas Sales: Nama Sales Rep & ID.
* **Tabel Rincian SKU:**
  * Kolom: No, Kode SKU, Deskripsi Produk, Qty, Harga Satuan (Rp), Total Subtotal (Rp).
* **Footer:** Total Nilai Pesanan (Terbilang Rupiah), Catatan Pembayaran, Kotak Tanda Tangan (Penerima Toko, Sopir/Pengirim, Otorisasi Gudang).

---

## 4. Rencana Implementasi Bertahap (Step-by-Step Implementation)

1. **Step 1: Setup Branch & Migration DDL**
   - Buat branch `feat/async-invoice-pdf-generation`.
   - Buat migration file `000008_create_order_invoices.up.sql` dan `down.sql`.
2. **Step 2: Install Dependensi PDF Generator**
   - Tambahkan library `github.com/jung-kurt/gofpdf` ke `order-service/go.mod`.
3. **Step 3: Domain Entity & Outbound Repository**
   - Buat entity `domain.OrderInvoice` dan interface `domain.InvoiceRepository`.
   - Implementasikan PostgreSQL adapter untuk `order_invoices`.
4. **Step 4: PDF Generator Service**
   - Buat service `pkg/pdf/invoice_generator.go` yang menerima data agregat order dan menghasilkan berkas PDF di filesystem.
5. **Step 5: RabbitMQ Invoice Consumer Worker**
   - Buat consumer di `internal/adapter/inbound/rabbitmq/invoice_consumer.go` yang subscribe ke antrean `routeforce.invoice.generation`.
   - Tambahkan worker lifecycle di `cmd/main.go`.
6. **Step 6: HTTP Inbound Endpoint di Go Fiber**
   - Tambahkan endpoint `GET /api/v1/orders/:id/invoice` (mengembalikan metadata status pembuatan invoice).
   - Tambahkan endpoint `GET /api/v1/orders/:id/invoice/download` (streaming berkas PDF via Fiber `c.SendFile(...)`).
7. **Step 7: Automated Integration Test & Verification Script**
   - Buat skrip pengujian `scripts/test_invoice_async.sh` untuk mensimulasikan alur end-to-end: Approve Order ➡️ Tunggu Worker memproses ➡️ Verifikasi berkas PDF terbuat di disk ➡️ Download via HTTP Fiber 200 OK.

---

## 5. Kriteria Penerimaan (Acceptance Criteria)

- [ ] Approval pesanan (`POST /api/v1/orders/:id/approve`) tidak terhambat (*response time* < 100ms) dan tetap sukses menerbitkan event Outbox.
- [ ] Worker RabbitMQ berhasil memproses event `order.confirmed` dan menghasilkan file PDF yang valid dan dapat dibuka.
- [ ] Record pada tabel `order_invoices` tercatat dengan status `ready` beserta ukuran file dan path yang valid.
- [ ] Endpoint `GET /api/v1/orders/:id/invoice/download` berhasil menyajikan PDF dengan header `Content-Type: application/pdf` dan status 200 OK.
- [ ] Jika event yang sama diterima dua kali (*duplicate delivery*), worker mengenali status `ready` dan tidak melakukan render ulang (*idempotency*).
- [ ] Seluruh unit test dan script integrasi lulus 100%.
