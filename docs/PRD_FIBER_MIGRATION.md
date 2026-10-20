# PRD: Migrasi HTTP Inbound Adapter ke Go Fiber

**Versi:** 1.0  
**Tanggal:** 20 Oktober 2026  
**Status:** Ready for Implementation  
**Branch:** `feat/fiber-migration` (Base: `feat/product-and-warehouse-management`)  
**Target Services:** `order-service` & `inventory-service`  

---

## 1. Latar Belakang & Tujuan (Background & Objectives)

### 1.1 Latar Belakang
Saat ini, `order-service` dan `inventory-service` menggunakan standar pustaka Go `net/http` (`http.ServeMux`) untuk lapisan HTTP inbound adapter. Karena `net/http.ServeMux` memiliki keterbatasan dalam pola RESTful routing, kode saat ini mengandalkan:
- Parsing manual path parameter menggunakan `strings.Split(r.URL.Path, "/")` (misalnya pada detail order, update toko, dan mutasi gudang).
- Implementasi manual untuk middleware umum seperti IP Rate Limiter, CORS, dan context wrapping.
- Boilerplate deserialisasi payload JSON (`json.NewDecoder(r.Body).Decode(&req)`).

### 1.2 Tujuan
1. **Meningkatkan Developer Experience (DX)**: Menyediakan deklarasi rute yang ekspresif (`app.Group("/api/v1")`, rute dengan parameter `:id`, query parser otomatis, dan validasi).
2. **Memanfaatkan Middleware Ekosistem Fiber**: Mengganti custom middleware dengan modul resmi Fiber yang sudah teruji (`fiber/middleware/limiter`, `fiber/middleware/cors`, `fiber/middleware/recover`, `fiber/middleware/logger`).
3. **Memaksimalkan Throughput & Efisiensi Memori**: Menggunakan engine `fasthttp` dari Fiber untuk menangani transaksi frekuensi tinggi (SFA mobile sync & dashboard query).
4. **Menjaga Integritas Arsitektur Hexagonal**: Memastikan **0% perubahan** pada lapisan Domain (`internal/domain`), Use Cases (`internal/application`), serta Outbound Adapters (PostgreSQL, MongoDB, Redis, RabbitMQ, gRPC).

---

## 2. Arsitektur & Strategi Fallback (Chi Compatibility)

### 2.1 Isolasi Perubahan (Hexagonal Boundary)
Karena proyek ini menganut *Hexagonal Architecture*, lapisan HTTP hanyalah sebuah **Inbound Adapter**.
```
               +------------------------------------------------+
               |             INBOUND ADAPTERS                   |
               |  [gRPC Adapter]  [RabbitMQ]  [HTTP Fiber]      |
               +-----------------------+------------------------+
                                       |
                                       v
               +------------------------------------------------+
               |             APPLICATION LAYER                  |
               |        (Use Cases, Commands, Queries)          |
               +-----------------------+------------------------+
                                       |
                                       v
               +------------------------------------------------+
               |                DOMAIN LAYER                    |
               |       (Entities, Value Objects, Ports)         |
               +-----------------------+------------------------+
                                       |
                                       v
               +------------------------------------------------+
               |            OUTBOUND ADAPTERS                   |
               |   [PostgreSQL]  [MongoDB]  [Redis]  [RabbitMQ] |
               +------------------------------------------------+
```
Perubahan **hanya** terjadi pada kotak `[HTTP Fiber]` dan file `cmd/main.go`.

### 2.2 Strategi Branching & Fallback ke Chi
- Branch aktif untuk migrasi ini adalah `feat/fiber-migration`.
- Branch asal (`feat/product-and-warehouse-management`) tetap bersih dan berfungsi normal sebagai baseline.
- **Kemudahan beralih ke Chi**: Jika sewaktu-waktu diputuskan menggunakan `Chi` (misalnya karena membutuhkan kepatuhan 100% pada ekosistem `http.Handler` standar), kita cukup membuat branch `feat/chi-migration` dari base yang sama atau cukup mengganti implementasi di `internal/adapter/inbound/http/` tanpa pernah menyentuh domain atau use case logic.

---

## 3. Scope of Work (Lingkup Perubahan)

### 3.1 Service: `order-service`
1. **Dependencies (`go.mod`)**:
   - Tambah `github.com/gofiber/fiber/v2` (atau `v3`).
   - Tambah `github.com/gofiber/contrib/otelfiber` untuk OpenTelemetry distributed tracing.
2. **Middleware (`internal/adapter/inbound/http/middleware.go`)**:
   - `AuthMiddleware`: Validasi Bearer JWT token, simpan `TokenClaims` ke `c.Locals("claims", claims)`.
   - `RequireRole`: Role-Based Access Control (RBAC) guard (`Sales Rep`, `Supervisor`, `Owner`).
   - Ganti custom Rate Limiter dengan `fiber/middleware/limiter`.
   - Ganti custom CORS dengan `fiber/middleware/cors`.
3. **Handlers Migration**:
   - `AuthHandler`: Login (`/api/v1/auth/login`), Profile (`/api/v1/staff/profile`), Routes Today (`/api/v1/routes/today`).
   - `StoreHandler`: CRUD Toko, Territories, dan Staff assignment (`/api/v1/stores`, `/api/v1/territories`, `/api/v1/staff`).
   - `VisitHandler`: Check-in, Today visits, detail visit (`/api/v1/visits/*`).
   - `ProductHandler` & `WarehouseHandler`: Manajemen produk & stok gudang (`/api/v1/products/*`, `/api/v1/warehouses/*`).
   - `OrderHandler`: Create, list, detail, update, cancel, approve order (`/api/v1/orders/*`).
   - `SyncHandler`: Offline batch sync transaksi (`/api/v1/sync/batch`).
   - `CatalogHandler` & `ReportHandler`: Read model produk & laporan wilayah MongoDB (`/api/v1/catalog/*`, `/api/v1/reports/*`).
   - `PaymentHandler`: Pencatatan tagihan/collection & webhook payment gateway (`/api/v1/payments/*`, `/api/v1/webhooks/payment`).
4. **Bootstrap & Server Lifecycle (`cmd/main.go`)**:
   - Inisialisasi `app := fiber.New(fiber.Config{...})`.
   - Setup graceful shutdown terpadu bersama gRPC server menggunakan `app.Shutdown()`.

### 3.2 Service: `inventory-service`
1. **Dependencies (`go.mod`)**:
   - Tambah Fiber dan OTel plugin.
2. **HTTP Handlers**:
   - Endpoint reservasi, konfirmasi, rilis stok, dan monitoring gudang (`/api/v1/inventory/*`).
   - Endpoint notifikasi internal gudang (`/api/v1/warehouse/notifications`).
3. **Penanganan Khusus SSE (Server-Sent Events) (`/api/v1/warehouse/events`)**:
   - Migrasi dari `http.Flusher` `net/http` ke `c.Context().SetBodyStreamWriter()` pada fasthttp / Fiber.
   - Tetap mendukung channel broadcast `notifService.Subscribe()` dan mendeteksi client disconnect.

---

## 4. Rincian Teknis & Panduan Desain (Technical Design)

### 4.1 Standar Struktur Handler Fiber
Setiap handler menginjeksi Use Case yang relevan dan menggunakan signature Fiber standar:
```go
type OrderHandler struct {
    createOrderUseCase *application.CreateOrderUseCase
    getOrderUseCase    *application.GetOrderUseCase
    // ...
}

func (h *OrderHandler) HandleCreateOrder(c *fiber.Ctx) error {
    var req CreateOrderRequestBody
    if err := c.BodyParser(&req); err != nil {
        return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
            "error": "invalid request payload",
        })
    }

    // Eksekusi Use Case
    order, err := h.createOrderUseCase.Execute(c.UserContext(), input)
    if err != nil {
        return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": err.Error()})
    }

    return c.Status(fiber.StatusCreated).JSON(order)
}
```

### 4.2 Auth & Context Propagation
- Klaim JWT disimpan di Fiber Context:
  ```go
  c.Locals("routeforce_auth_claims", claims)
  ```
- Helper function untuk mengambil klaim:
  ```go
  func GetClaims(c *fiber.Ctx) (*domain.TokenClaims, bool) {
      claims, ok := c.Locals("routeforce_auth_claims").(*domain.TokenClaims)
      return claims, ok
  }
  ```
- `c.UserContext()` diteruskan ke pemanggilan Use Case agar OpenTelemetry TraceContext (Span ID, Trace ID) tetap tersambung dari HTTP hingga query database / gRPC client.

### 4.3 Implementasi SSE di Fiber
```go
func (h *InventoryHttpHandler) HandleWarehouseEventsStream(c *fiber.Ctx) error {
    c.Set("Content-Type", "text/event-stream")
    c.Set("Cache-Control", "no-cache")
    c.Set("Connection", "keep-alive")
    c.Set("Transfer-Encoding", "chunked")

    ch, unsub := h.notifService.Subscribe()

    c.Context().SetBodyStreamWriter(func(w *bufio.Writer) {
        defer unsub()
        // Kirim initial ping
        fmt.Fprintf(w, "event: connected\ndata: {\"status\":\"connected\"}\n\n")
        _ = w.Flush()

        notify := c.Context().Done()
        for {
            select {
            case <-notify:
                return
            case notif, ok := <-ch:
                if !ok {
                    return
                }
                data, _ := json.Marshal(notif)
                fmt.Fprintf(w, "event: %s\ndata: %s\n\n", notif.EventType, string(data))
                if err := w.Flush(); err != nil {
                    return
                }
            }
        }
    })
    return nil
}
```

---

## 5. Rencana Pengujian & Validasi (Testing & Verification Plan)

1. **Unit Testing HTTP Handler**:
   - Migrasikan `httptest.NewRecorder()` ke `app.Test(req, -1)`.
   - Pastikan status code, JSON response structure, dan error handling sesuai spesifikasi API v1.
2. **Kompabilitas Frontend & Client**:
   - `field-client` (React Native / Offline app) tetap dapat melakukan login, sinkronisasi rute harian, dan submit batch sync tanpa error CORS atau format response.
   - `admin-dashboard` (React desktop) tetap dapat menampilkan katalog, data toko, monitoring gudang, dan laporan wilayah.
3. **SSE & Real-Time Notification**:
   - Verifikasi stream event gudang melalui `curl -N http://localhost:8082/api/v1/warehouse/events` menerima event saat order baru dibuat.
4. **OpenTelemetry Tracing**:
   - Verifikasi span HTTP terekam di Jaeger / OpenTelemetry Collector dan tersambung ke child span PostgreSQL & gRPC.

---

## 6. Checklist Eksekusi (Implementation Checklist)

- [x] Buat branch checkout `feat/fiber-migration` dari commit bersih.
- [ ] Install dependency Fiber & Otelfiber di `order-service` dan `inventory-service`.
- [ ] Implementasikan Fiber Auth & RBAC Middleware di `order-service`.
- [ ] Migrasikan seluruh handler HTTP di `order-service`.
- [ ] Update routing & graceful shutdown di `order-service/cmd/main.go`.
- [ ] Migrasikan handler HTTP & SSE di `inventory-service`.
- [ ] Update routing & graceful shutdown di `inventory-service/cmd/main.go`.
- [ ] Update unit tests handler HTTP ke `app.Test()`.
- [ ] Verifikasi build (`go build ./...`) dan integrasi end-to-end.
