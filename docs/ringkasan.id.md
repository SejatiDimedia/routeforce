# RouteForce: Otomasi Distribusi dan Penjualan Lapangan untuk Industri Barang Konsumsi

Platform operasional terpadu bagi distributor dan prinsipal FMCG untuk mengelola rute kunjungan toko, pemesanan barang tanpa sinyal internet, dan reservasi stok gudang secara tepat waktu.

## Latar Belakang

Operasional distribusi barang konsumsi (*fast-moving consumer goods*) yang melibatkan puluhan hingga ratusan sales rep di lapangan kerap terbentur masalah klasik:

- Sinyal seluler tidak stabil atau hilang sama sekali di banyak area toko (pasar tradisional, rute pelosok), membuat sales rep tidak bisa input pesanan di tempat dan pekerjaan tertunda.
- Stok gudang tidak terhubung real-time saat banyak sales rep memesan bersamaan, sehingga barang yang fisiknya sudah habis tetap dijanjikan ke toko (overselling).
- Kehadiran fisik sales rep di toko sulit dipastikan keabsahannya, memicu keraguan apakah kunjungan benar-benar dilakukan di lokasi atau sekadar dicatat dari jauh.
- Rekonsiliasi data manual setiap sore memakan waktu berjam-jam dan rawan bentrok ketika puluhan sales mengirimkan tumpukan order secara serentak.
- Penarikan laporan penjualan per wilayah berjalan lambat dan membebani server transaksi utama apabila ditarik di tengah jam kerja aktif.

## Tujuan

- Memastikan sales rep tetap bisa mencatat kunjungan dan pesanan toko secara lancar meski koneksi internet terputus total.
- Mengunci stok gudang secara otomatis saat order dibuat agar tidak terjadi penjualan ganda.
- Memverifikasi kehadiran fisik sales rep di toko melalui pengecekan radius lokasi GPS otomatis.
- Mencegah risiko kredit macet sedari awal dengan mengevaluasi sisa limit kredit dan riwayat pembayaran toko sebelum order disetujui.
- Menetapkan alur persetujuan berjenjang sesuai nilai pesanan guna menjaga tata kelola dan kontrol finansial.
- Menyajikan analitik performa wilayah secara real-time tanpa memperlambat pemrosesan transaksi harian.

## Solusi

- **Pencatatan Order dan Kunjungan Tetap Jalan Tanpa Sinyal**: Sales rep bisa langsung mengecek katalog, input pesanan toko, dan check-in di lokasi meski tanpa koneksi internet. Semua data tersimpan aman di perangkat dan otomatis tersinkronisasi begitu sinyal kembali.
- **Penguncian Stok Otomatis Mencegah Order Ganda**: Begitu pesanan masuk, stok di gudang wilayah langsung di-hold sementara dengan batas waktu reservasi otomatis. Tidak ada lagi kasus barang yang sama dijanjikan ke toko berbeda.
- **Validasi Kehadiran Fisik dengan Radius Lokasi Toko**: Titik GPS saat sales check-in dicocokkan otomatis dengan koordinat toko yang terdaftar. Kunjungan yang dilakukan di luar batas radius yang ditentukan akan langsung ditandai.
- **Pengecekan Otomatis Limit Kredit dan Riwayat Pembayaran Toko**: Setiap pesanan baru otomatis dinilai berdasarkan riwayat keterlambatan bayar dan sisa batas kredit toko sebelum diteruskan ke tahap persetujuan, membatasi potensi kredit macet sejak awal.
- **Alur Approval Fleksibel Sesuai Nilai Transaksi**: Pesanan bernilai kecil dapat terkonfirmasi secara instan, pesanan bernilai sedang diteruskan ke supervisor area, sedangkan pesanan bernilai besar memerlukan otorisasi ganda hingga tingkat distributor owner.
- **Cetak Faktur dan Surat Jalan Otomatis di Latar Belakang**: Faktur resmi dan surat jalan langsung diproses di background segera setelah order disetujui, lengkap dengan notifikasi ringkasan pesanan ke WhatsApp, email, maupun Telegram tanpa membuat aplikasi lambat.
- **Dashboard Analitik Wilayah Tanpa Membebani Transaksi**: Manajemen dan supervisor dapat memantau performa penjualan, rute harian, dan pencapaian target per wilayah secara real-time lewat dashboard khusus yang terpisah dari sistem transaksi.

## Hasil

- **Nol Alokasi Ganda pada Uji Konkurensi**: Pada simulasi perebutan stok (100 request bersamaan memperebutkan 10 unit barang), sistem secara akurat mengonfirmasi tepat 10 pesanan dan menolak 90 pesanan lainnya karena stok habis, mencatatkan 0 kesalahan tak terduga (*zero unexpected errors*).
- **Sinkronisasi Data Offline Massal yang Andal**: Mekanisme sinkronisasi batch berhasil memproses kiriman data massal dari berbagai perangkat sales secara paralel dengan tingkat keberhasilan uji di atas 98% dan latensi p95 di bawah 800ms.
- **Pembuatan Dokumen Tanpa Hambatan**: Proses cetak PDF faktur dan surat jalan dipindahkan sepenuhnya ke pemrosesan latar belakang (*background worker*), menjaga respon aplikasi tetap instan saat order disetujui.
- **Verifikasi Kunjungan yang Akurat**: Perhitungan selisih jarak antara posisi check-in sales dan titik lokasi fisik toko berjalan presisi, memudahkan identifikasi kunjungan yang dilakukan di luar area toko.

## Teknologi

Go, Python, TypeScript (NestJS & React), PostgreSQL, MongoDB, Redis, RabbitMQ, dan Docker.

## Konsultasi Proyek

Diskusikan kebutuhan arsitektur sistem distribusi, integrasi penjualan lapangan, dan platform transaksi bisnis Anda bersama kami.
