# Menjalankan demo RouteForce lewat Tailscale

## Akun Tailscale di Mac

Perangkat demo terdaftar sebagai `routeforce-demo`. Identitas akun Tailscale yang dipakai tercatat di `data/demo/tailscale-account.txt`, di luar Git.

## Persiapan pertama di Mac

1. Buka Docker Desktop dan tunggu sampai Docker siap.
2. Jika CLI Tailscale belum tersedia, jalankan `brew install tailscale`. Skrip demo akan menjalankan daemon Tailscale sendiri. [Formula Tailscale di Homebrew](https://formulae.brew.sh/formula/tailscale)
3. Dari root proyek, jalankan `bash scripts/demo.sh setup` untuk membangun image, menyiapkan data contoh, dan menjalankan stack demo. Di Mac yang sudah disiapkan, langsung ikuti langkah sebelum demo.

## Sebelum demo

Buka Docker Desktop dan tunggu sampai Docker siap. Dari root proyek, jalankan perintah berikut.

```bash
bash scripts/demo.sh login
bash scripts/demo.sh start
bash scripts/demo.sh publish
```

- `login` menjalankan Tailscale dan memakai sesi yang tersimpan. Kalau muncul tautan login, buka tautannya dan masuk dengan akun yang tercatat di atas.
- `start` menjalankan stack dari image yang sudah dibangun dan menunggu layanan siap. Data demo dari sesi sebelumnya tetap tersimpan.
- `publish` menampilkan dua URL HTTPS publik. Port `443` adalah Admin Dashboard dan port `8443` adalah Field Client. Kalau Tailscale meminta **Enable Funnel**, buka tautan persetujuannya dan aktifkan Funnel. [Panduan Funnel](https://tailscale.com/docs/features/tailscale-funnel)

Sebelum membagikan link, buka kedua URL dan tes login dari HP lewat data seluler. Funnel berjalan di latar belakang setelah Terminal ditutup. Agar link tetap bisa diakses, Mac perlu tetap aktif, terhubung ke internet, dan menjalankan Docker. [Dokumentasi Funnel CLI](https://tailscale.com/docs/reference/tailscale-cli/funnel)

## Mengecek status

```bash
bash scripts/demo.sh status
tailscale --socket="/tmp/routeforce-demo-$(id -u).sock" funnel status
```

Perintah pertama menampilkan status container. Perintah kedua menampilkan URL yang sedang dipublikasikan. Jika link belum bisa dibuka setelah publikasi pertama, tunggu propagasi DNS yang bisa memakan waktu hingga 10 menit. [Panduan DNS Funnel](https://tailscale.com/docs/features/tailscale-funnel#dns-propagation)

## Setelah demo

Jalankan `bash scripts/demo.sh unpublish` untuk menutup akses publik. Kalau ingin menghentikan container juga, lanjutkan dengan `bash scripts/demo.sh stop`. Data tetap tersimpan untuk demo berikutnya.

## Akun RouteForce untuk klien

Klien bisa membuka link Funnel di browser tanpa akun Tailscale. Mereka masuk menggunakan akun RouteForce sesuai peran yang ingin didemokan.

| Halaman | Peran | Email demo |
| --- | --- | --- |
| Admin Dashboard | Supervisor | `supervisor@routeforce.local` | password123
| Admin Dashboard | Gudang | `warehouse@routeforce.local` |
| Admin Dashboard | Pemilik | `owner@routeforce.local` |
| Field Client | Sales Timur | `sales@routeforce.local` |
| Field Client | Sales Barat | `sales.west@routeforce.local` |

Kelima akun memakai password demo yang tersimpan di `data/demo/login.txt`, di luar Git.
