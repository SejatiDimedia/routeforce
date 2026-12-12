# Ringkasan STAR — RouteForce
> **Fokus Utama & Karakter Proyek**: **Distributed Data Reliability, Fault Tolerance, & Offline-First Resiliency**  
> *(Menjamin transaksi Zero Data Loss saat jaringan atau server downstream bermasalah, bebas race condition stok gudang, dan operasional luring di area blank spot)*

### Situasi (Situation)
Sales lapangan di industri distribusi FMCG sering kesulitan mencatat pesanan karena toko berada di area *blank spot* (tanpa sinyal seluler). Di sisi lain, kantor pusat memerlukan data transaksi yang cepat, stok barang di gudang rawan rebutan (*race condition / overselling*) saat dipesan bersamaan, dan keabsahan fisik kunjungan sales ke toko sulit diverifikasi.

### Tugas (Task)
Membangun arsitektur *microservices* terdistribusi (Go, Python, TypeScript) yang berfokus pada **Distributed Data Reliability & Offline-First Resiliency** dengan spesifikasi:
- **Operasional Luring (*Offline-First*)**: Memungkinkan sales tetap mencatat kunjungan dan transaksi pesanan di lapangan tanpa koneksi internet.
- **Keandalan Transaksi (*Zero Data Loss*)**: Menjamin data transaksi tidak hilang saat transmisi jaringan terputus atau server hilir mengalami gangguan.
- **Kontrol Konkurensi Stok**: Mencegah alokasi ganda (*overselling*) saat ratusan sales memesan barang yang sama di detik yang bersamaan.
- **Pola Pemisahan Beban (CQRS)**: Memisahkan beban penulisan transaksi harian dari kueri agregasi laporan analitik wilayah yang berat.
- **Manajemen Risiko & Approval**: Mengotomatiskan evaluasi risiko kredit toko dan memberlakukan alur persetujuan berjenjang (*Multi-Tier Approval*).
- **Observabilitas Terdistribusi**: Mengintegrasikan sistem pelacakan latensi *end-to-end* lintas service.

### Aksi (Action)
- **Core Microservice (Go Fiber v2)**: Membangun `order-service` berbasis *Hexagonal Architecture (Ports and Adapters)* agar *domain logic* terisolasi murni dari database/HTTP dan mudah diuji dengan *mock interface*.
- **Pola CQRS (PostgreSQL & MongoDB)**: Menggunakan PostgreSQL 16 untuk penulisan transaksi bergaransi ACID (Command), dan MongoDB 7 sebagai *read model* denormalisasi untuk katalog produk dan laporan penjualan wilayah (Query).
- **Keandalan Antrean (RabbitMQ)**:
  - Menerapkan *Transactional Outbox Pattern* (`outbox_events`) dalam satu transaksi atomik database dengan data pesanan.
  - Memasang *Centralized Dead Letter Exchange* (`routeforce.dlx`) dengan antrean karantina terdedikasi (`routeforce.invoices.dlq`, `routeforce.notifications.dlq`).
  - Mengimplementasikan *Smart Progressive Retry (Exponential Backoff)*: membedakan *permanent/schema error* (*fail-fast* langsung ke DLQ) dan *transient error* (retry 3x sebelum dievakuasi ke DLQ) dengan metadata audit `x-death`.
- **Kontrol Konkurensi Stok (Go gRPC & Redis Lock)**: Membangun `inventory-service` dengan protokol reservasi dua fase (`ReserveStock` -> `ConfirmStock`/`ReleaseStock`) yang diproteksi oleh *Distributed Lock* di Redis berbasis skrip Lua.
- **Evaluasi Risiko Kredit (Python gRPC)**: Mengembangkan microservice analitik `ai-service` via gRPC untuk menghitung skor kelayakan kredit toko secara otomatis sebelum order disetujui.
- **PWA Offline-First & Geofencing**: Mengembangkan PWA untuk sales lapangan dengan penyimpanan lokal IndexedDB, format ID transaksi ULID, dan validasi radius GPS (*Geofencing Guard*) saat check-in toko.
- **Pemrosesan Asinkron di Background**: Memindahkan proses *render* PDF invoice (`gofpdf`) dan *dispatch* notifikasi omnichannel (Email, WhatsApp mock, Telegram) ke *worker* terpisah agar respon API utama tetap cepat.
- **Observabilitas**: Memasang OpenTelemetry SDK dan Jaeger untuk penelusuran *distributed tracing* lintas microservices.

### Hasil (Result)
- **0 Alokasi Ganda pada Uji Konkurensi**: Pada uji beban k6 (100 *virtual users* bersamaan memperebutkan 10 unit barang), tepat 10 pesanan terkonfirmasi dan 90 ditolak dengan HTTP 422 (*insufficient stock*) tanpa *unexpected errors*.
- **Tingkat Keberhasilan Sinkronisasi > 98%**: Sinkronisasi *batch* luring memproses ribuan antrean transaksi paralel dengan respons HTTP 207 Multi-Status dan latensi p95 di bawah 800ms.
- **Resiliensi Antrean Teruji (Zero Data Loss)**: Seluruh pesan gagal atau server *downstream* timeout berhasil diamankan di DLQ dengan metadata `x-death`, mencegah *poison pill loop*, dan lulus 100% pada *test suite* unit test serta simulasi integrasi live RabbitMQ.
- **Latensi API Utama Tetap Sub-Milidetik**: Pemindahan tugas berat ke *background worker* asinkron menjaga respon API pemesanan utama tetap cepat.
- **Audit Kunjungan Akurat**: Validasi geofencing GPS berhasil mendeteksi dan menandai kunjungan yang dicatat di luar radius fisik toko, mencegah manipulasi absensi sales.
