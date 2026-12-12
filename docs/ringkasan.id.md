# RouteForce: Otomasi Distribusi dan Penjualan Lapangan untuk Industri Barang Konsumsi (FMCG)

Platform operasional terpadu bagi distributor dan prinsipal FMCG untuk mengelola rute kunjungan toko, pemesanan barang tanpa sinyal internet, alokasi stok gudang bebas *race condition*, dan penerbitan faktur asinkron berbasis *microservices*.

---

## Latar Belakang & Inspirasi Proyek

Proyek **RouteForce** berawal dari inisiatif mandiri untuk membedah dan mengimplementasikan solusi dari spesifikasi kebutuhan nyata (*real business requirements*) sistem *Sales Force Automation* (SFA) dan *Route-to-Market* di industri FMCG. 

Operasional distribusi barang konsumsi skala besar yang melibatkan ratusan tenaga penjual (*sales rep*) di lapangan kerap terbentur kendala klasik:

- **Area Blank Spot**: Sinyal seluler tidak stabil atau hilang total saat sales mengunjungi toko di pasar tradisional atau pelosok, membuat pencatatan pesanan tertunda.
- **Stok Gudang Rebutan (*Race Condition*)**: Banyak sales memesan produk yang sama secara bersamaan di jam sibuk, memicu *overselling* (barang fisik sudah habis tapi tetap terkonfirmasi ke toko).
- **Verifikasi Kunjungan Fisik**: Sulit membuktikan apakah sales rep benar-benar mendatangi gerai fisik toko atau sekadar mencatat dari jarak jauh.
- **Risiko Piutang & Kredit Macet**: Pesanan bernilai besar disetujui tanpa evaluasi batas kredit (*credit limit*) dan riwayat keterlambatan bayar toko.
- **Risiko Kehilangan Data Transaksi**: Sistem antrean asinkron rentan kehilangan data saat terjadi gangguan jaringan atau kegagalan server hilir (*downstream services*), atau sebaliknya mengalami antrean macet total akibat pesan yang rusak (*poison pill loop*).
- **Beban Pelaporan Transaksi**: Penarikan laporan penjualan per wilayah memperlambat database operasional utama jika ditarik di jam transaksi aktif.

---

## Solusi Arsitektur

RouteForce dibangun menggunakan arsitektur **Polyglot Microservices** dengan pemisahan tanggung jawab yang tegas:

1. **Pencatatan Offline-First & Validasi Geofencing**: Sales rep dapat mencatat pesanan dan check-in toko secara instan tanpa internet via PWA (IndexedDB + ULID). Titik lokasi GPS sales diverifikasi otomatis dengan radius toleransi toko untuk mencegah kecurangan kunjungan.
2. **Penguncian Stok Atomik Bebas Race Condition**: Melalui `inventory-service` (Go gRPC), alokasi stok diproteksi oleh *Distributed Lock* di Redis menggunakan skrip Lua. Reservasi stok berlangsung dua fase (`ReserveStock` -> `ConfirmStock`/`ReleaseStock`) sehingga mustahil terjadi alokasi ganda.
3. **Pola CQRS Dual Database**: Operasi penulisan transaksi (Command) disimpan ke PostgreSQL 16 demi jaminan ACID, sementara model pembacaan (Query) katalog dan laporan analitik dialirkan ke MongoDB 7 agar agregasi data ribuan toko berjalan instan.
4. **Keandalan Transaksi (Transactional Outbox + DLQ + Smart Retry)**:
   - Data transaksi dan event antrean disimpan dalam satu transaksi atomik database (`outbox_events`).
   - Dilengkapi *Centralized Dead Letter Exchange* (`routeforce.dlx`) dan antrean karantina DLQ (`routeforce.invoices.dlq`, `routeforce.notifications.dlq`).
   - Menerapkan *Smart Progressive Retry (Exponential Backoff)*: error sementara (koneksi database/server timeout) di-retry hingga 3 kali, sedangkan error format data langsung dievakuasi ke DLQ (*fail-fast*), menjamin *zero data loss* tanpa menyumbat antrean utama.
5. **Evaluasi Risiko Kredit Otomatis**: Microservice analitik Python (`ai-service`) menilai profil risiko toko secara instan via gRPC sebelum pesanan diteruskan ke alur persetujuan berjenjang (*Multi-Tier Approval*).
6. **Pemrosesan Dokumen & Notifikasi Asinkron**: Pembuatan PDF faktur resmi dan surat jalan di-offload ke *background worker* Go, sementara pengiriman notifikasi multi-saluran (Email, WhatsApp, Telegram, In-App) ditangani secara asinkron oleh `notification-service` (NestJS).

---

## Hasil & Pengujian

- **Nol Alokasi Ganda pada Uji Stres Konkurensi**: Pada simulasi perebutan stok k6 (100 transaksi paralel memperebutkan 10 unit barang), sistem secara presisi mengonfirmasi tepat 10 pesanan dan menolak 90 pesanan lainnya dengan 0 kesalahan tak terduga (*zero unexpected errors*).
- **Tingkat Keberhasilan Sinkronisasi Luring > 98%**: Mekanisme sinkronisasi *batch* berhasil memproses ribuan data transaksi offline secara paralel dengan respons HTTP 207 Multi-Status dan latensi p95 di bawah 800ms.
- **Resiliensi Antrean Teruji (Zero Data Loss)**: Seluruh skenario penolakan pesan (format rusak, record tidak ditemukan, dan gangguan server) terverifikasi mendarat di DLQ lengkap dengan metadata forensik `x-death`, mencatatkan kelulusan 100% pada rangkaian uji unit dan uji integrasi terotomasi.
- **Latensi API Utama Tetap Cepat**: Pemindahan tugas berat pembuatan PDF faktur dan notifikasi omnichannel ke *background worker* menjaga latensi API pemesanan utama tetap sub-milidetik.

---

## Teknologi

- **Backend & Services**: Go 1.25 (Go Fiber v2, gRPC), Python 3.11 (gRPC), TypeScript (NestJS 10).
- **Data & Caching**: PostgreSQL 16, MongoDB 7, Redis 7 (Lua Scripting).
- **Message Broker & Reliability**: RabbitMQ 3.13 (Topic Exchange, Dead Letter Exchange, Dead Letter Queue, Outbox Pattern).
- **Frontend**: React 18, Vite 6, `react-native-web` (PWA Offline-First), Leaflet.
- **Observability & Testing**: OpenTelemetry, Jaeger 1.57, k6 Load Testing, Docker Compose.
