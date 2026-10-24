# Ringkasan STAR (CV & LinkedIn) — RouteForce

### Situasi (Situation)
Perusahaan distribusi barang konsumsi (FMCG) kerap mengalami inefisiensi operasional berat akibat sales rep kehilangan akses input data saat berada di area tanpa sinyal seluler, stok gudang teralokasi ganda akibat order paralel tanpa kontrol konkurensi, absennya verifikasi fisik kunjungan gerai, serta risiko kredit macet dari pesanan bernilai besar yang disetujui tanpa evaluasi risiko.

### Tugas (Task)
Merancang dan mengimplementasikan arsitektur platform terdistribusi skala tinggi yang mendukung operasional luring (*offline-first*), alokasi stok bebas *race condition*, evaluasi risiko kredit otomatis, dan tata kelola persetujuan berjenjang dengan pelacakan performa menyeluruh.

### Aksi (Action)
Membangun sistem *polyglot microservices* berbasis arsitektur heksagonal menggunakan Go Fiber v2 (`order-service`) dengan pola Transactional Outbox dan RabbitMQ, Go gRPC (`inventory-service`) dengan *distributed lock* Redis berbasis skrip Lua, Python 3.11 (`ai-service`) untuk scoring risiko kredit via gRPC, serta PWA sales lapangan berbasis ULID dan konsol supervisor React 18 dengan instrumentasi penjejakan OpenTelemetry/Jaeger.

### Hasil (Result)
Menghasilkan platform yang terbukti tahan beban tinggi dengan 0 alokasi ganda pada uji stres 100 transaksi bersamaan memperebutkan 10 unit barang, tingkat keberhasilan sinkronisasi luring di atas 98% dengan latensi p95 di bawah 800ms, isolasi pembuatan PDF faktur di latar belakang tanpa membebani API utama, serta kelulusan 100% pada seluruh rangkaian uji unit dan uji integrasi terotomasi pada pipeline CI.
