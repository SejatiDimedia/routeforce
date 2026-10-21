package main

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"net"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gofiber/contrib/otelfiber/v2"
	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/limiter"
	"github.com/gofiber/fiber/v2/middleware/recover"
	_ "github.com/lib/pq"
	"go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc"
	"google.golang.org/grpc"
	"google.golang.org/grpc/reflection"

	orderv1 "routeforce/order-service/gen/proto/order/v1"
	grpcadapter "routeforce/order-service/internal/adapter/inbound/grpc"
	httpadapter "routeforce/order-service/internal/adapter/inbound/http"
	rabbitmqinbound "routeforce/order-service/internal/adapter/inbound/rabbitmq"
	aiadapter "routeforce/order-service/internal/adapter/outbound/ai"
	inventoryadapter "routeforce/order-service/internal/adapter/outbound/inventory"
	jwtadapter "routeforce/order-service/internal/adapter/outbound/jwt"
	mongoadapter "routeforce/order-service/internal/adapter/outbound/mongo"
	postgresadapter "routeforce/order-service/internal/adapter/outbound/postgres"
	rabbitmqadapter "routeforce/order-service/internal/adapter/outbound/rabbitmq"
	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
	"routeforce/order-service/pkg/telemetry"
)

func getEnv(key, defaultVal string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultVal
}

func main() {
	log.Println("[OrderService] Starting service initialization...")

	// 0. Initialize OpenTelemetry Distributed Tracing
	otelEndpoint := getEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "")
	otelEnabled := getEnv("OTEL_ENABLED", "true") == "true"
	serviceName := getEnv("OTEL_SERVICE_NAME", "order-service")
	appEnv := getEnv("APP_ENV", "development")

	shutdownTracer, err := telemetry.InitTracer(context.Background(), telemetry.Config{
		ServiceName: serviceName,
		Endpoint:    otelEndpoint,
		Environment: appEnv,
		Enabled:     otelEnabled,
	})
	if err != nil {
		log.Printf("[OrderService] Telemetry init error: %v", err)
	} else {
		defer func() {
			shutdownCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
			defer cancel()
			if err := shutdownTracer(shutdownCtx); err != nil {
				log.Printf("[OrderService] Telemetry shutdown error: %v", err)
			}
		}()
	}

	dbURL := getEnv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/routeforce?sslmode=disable")
	grpcPort := getEnv("GRPC_PORT", "50051")
	httpPort := getEnv("HTTP_PORT", "8081")
	jwtSecret := getEnv("JWT_SECRET", "routeforce-super-secret-jwt-key-for-development")

	// Strict Production Security Checks
	if appEnv == "production" {
		if jwtSecret == "routeforce-super-secret-jwt-key-for-development" || len(jwtSecret) < 32 {
			log.Fatalf("[OrderService] FATAL SECURITY: In production, JWT_SECRET must be set via environment variable and be at least 32 characters long.")
		}
	}

	// Connect to PostgreSQL with exponential backoff retry
	var db *sql.DB
	maxRetries := 15
	for i := 1; i <= maxRetries; i++ {
		db, err = sql.Open("postgres", dbURL)
		if err == nil {
			err = db.Ping()
			if err == nil {
				log.Println("[OrderService] Connected to PostgreSQL successfully")
				break
			}
		}
		log.Printf("[OrderService] Waiting for PostgreSQL (attempt %d/%d): %v\n", i, maxRetries, err)
		time.Sleep(2 * time.Second)
	}
	if err != nil {
		log.Fatalf("[OrderService] Could not connect to PostgreSQL after %d retries: %v", maxRetries, err)
	}
	defer db.Close()

	// Configure database connection pooling for high load
	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(5 * time.Minute)
	db.SetConnMaxIdleTime(2 * time.Minute)

	// Dependency Injection (Hexagonal Architecture wiring)
	// Outbound adapters
	orderRepo := postgresadapter.NewOrderRepository(db)
	staffRepo := postgresadapter.NewStaffPostgresRepository(db)
	storeRepo := postgresadapter.NewStorePostgresRepository(db)
	territoryRepo := postgresadapter.NewTerritoryPostgresRepository(db)
	visitRepo := postgresadapter.NewVisitPostgresRepository(db)
	productRepo := postgresadapter.NewProductPostgresRepository(db)
	warehouseRepo := postgresadapter.NewWarehousePostgresRepository(db)
	tokenService := jwtadapter.NewTokenService(jwtSecret)

	// Application Use Cases
	createOrderUseCase := application.NewCreateOrderUseCase(orderRepo, productRepo)
	getOrderUseCase := application.NewGetOrderUseCase(orderRepo, productRepo).
		WithStoreRepo(storeRepo).
		WithStaffRepo(staffRepo)
	listOrdersUseCase := application.NewListOrdersUseCase(orderRepo).
		WithProductRepo(productRepo).
		WithStoreRepo(storeRepo).
		WithStaffRepo(staffRepo)
	updateOrderUseCase := application.NewUpdateOrderUseCase(orderRepo, productRepo, productRepo)
	cancelOrderUseCase := application.NewCancelOrderUseCase(orderRepo)
	listProductsUseCase := application.NewListProductsUseCase(productRepo)

	// Connect to Inventory Service via gRPC
	inventoryAddr := getEnv("INVENTORY_GRPC_ADDR", "127.0.0.1:50052")
	inventoryClient, err := inventoryadapter.NewInventoryGrpcClient(inventoryAddr)
	if err != nil {
		log.Printf("[OrderService] Warning: failed to connect to inventory-service at %s: %v", inventoryAddr, err)
	} else {
		defer inventoryClient.Close()
		createOrderUseCase.WithInventory(storeRepo, warehouseRepo, inventoryClient)
		cancelOrderUseCase.WithInventory(inventoryClient)
		log.Printf("[OrderService] Connected to InventoryService at %s", inventoryAddr)
	}

	// Connect to AI Service via gRPC

	aiAddr := getEnv("AI_GRPC_ADDR", "127.0.0.1:50053")
	aiClient, err := aiadapter.NewAiGrpcClient(aiAddr)
	if err != nil {
		log.Printf("[OrderService] Warning: failed to connect to ai-service at %s: %v", aiAddr, err)
	} else {
		defer aiClient.Close()
		createOrderUseCase.WithAI(aiClient)
		log.Printf("[OrderService] Connected to AIService at %s", aiAddr)
	}

	// Transactional Outbox Pattern & Background Publisher Worker
	outboxRepo := postgresadapter.NewOutboxPostgresRepository(db)
	invoiceRepo := postgresadapter.NewInvoicePostgresRepository(db)

	rabbitURL := getEnv("RABBITMQ_URL", "amqp://guest:guest@localhost:5672/")

	workerCtx, workerCancel := context.WithCancel(context.Background())
	defer workerCancel()

	publisher, err := rabbitmqadapter.NewRabbitMQPublisher(rabbitURL, "routeforce.events")
	if err != nil {
		log.Printf("[OrderService] Warning: failed to connect to RabbitMQ at %s: %v (outbox publisher worker disabled until broker is available)", rabbitURL, err)
	} else {
		defer publisher.Close()
		outboxPublisher := application.NewOutboxPublisher(outboxRepo, publisher, "routeforce.events")
		go outboxPublisher.Start(workerCtx, 1*time.Second)
		invoiceConsumer := rabbitmqinbound.NewInvoiceConsumer(
			rabbitURL,
			"routeforce.events",
			"routeforce.invoice.generation",
			"storage/invoices",
			orderRepo,
			storeRepo,
			staffRepo,
			productRepo,
			invoiceRepo,
		)
		go invoiceConsumer.Start(workerCtx)

		log.Printf("[OrderService] Outbox Publisher connected to RabbitMQ at %s", rabbitURL)

	}

	loginUseCase := application.NewLoginUseCase(staffRepo, tokenService, 24*time.Hour)
	assignStoreUseCase := application.NewAssignStoreUseCase(storeRepo, staffRepo)
	createStoreUseCase := application.NewCreateStoreUseCase(storeRepo, territoryRepo, staffRepo)
	updateStoreUseCase := application.NewUpdateStoreUseCase(storeRepo, territoryRepo, staffRepo)
	deleteStoreUseCase := application.NewDeleteStoreUseCase(storeRepo)
	checkinVisitUseCase := application.NewCheckinVisitUseCase(visitRepo, storeRepo)
	checkoutVisitUseCase := application.NewCheckoutVisitUseCase(visitRepo)
	getVisitsUseCase := application.NewGetVisitsUseCase(visitRepo)

	createProductUseCase := application.NewCreateProductUseCase(productRepo, warehouseRepo)
	updateProductUseCase := application.NewUpdateProductUseCase(productRepo)
	deleteProductUseCase := application.NewDeleteProductUseCase(productRepo)
	manageStockUseCase := application.NewManageStockUseCase(warehouseRepo, productRepo)

	createTerritoryUseCase := application.NewCreateTerritoryUseCase(territoryRepo)
	updateTerritoryUseCase := application.NewUpdateTerritoryUseCase(territoryRepo)
	deleteTerritoryUseCase := application.NewDeleteTerritoryUseCase(territoryRepo)
	listTerritoriesUseCase := application.NewListTerritoriesUseCase(territoryRepo)

	// Inbound Adapters
	auditTrailRepo := postgresadapter.NewAuditTrailRepository(db)
	approveOrderUseCase := application.NewApproveOrderUseCase(orderRepo).
		WithProductRepo(productRepo).
		WithOutboxRepo(outboxRepo).
		WithAuditTrailRepo(auditTrailRepo)
	rejectOrderUseCase := application.NewRejectOrderUseCase(orderRepo, auditTrailRepo).
		WithInventory(inventoryClient).
		WithOutboxRepo(outboxRepo)
	getAuditTrailUseCase := application.NewGetOrderAuditTrailUseCase(auditTrailRepo)
	orderServer := grpcadapter.NewOrderServer(createOrderUseCase, orderRepo)
	authHandler := httpadapter.NewAuthHandler(loginUseCase, assignStoreUseCase, storeRepo)
	storeHandler := httpadapter.NewStoreHandler(createStoreUseCase, updateStoreUseCase, assignStoreUseCase, deleteStoreUseCase, storeRepo, territoryRepo, staffRepo).
		WithTerritoryUseCases(createTerritoryUseCase, updateTerritoryUseCase, deleteTerritoryUseCase, listTerritoriesUseCase)
	visitHandler := httpadapter.NewVisitHandler(checkinVisitUseCase, checkoutVisitUseCase, getVisitsUseCase)
	orderHandler := httpadapter.NewOrderHandler(createOrderUseCase, getOrderUseCase, listOrdersUseCase, updateOrderUseCase, cancelOrderUseCase).
		WithApproveOrder(approveOrderUseCase).
		WithRejectOrder(rejectOrderUseCase).
		WithAuditTrail(getAuditTrailUseCase).
		WithInvoiceRepo(invoiceRepo).
		WithOutboxRepo(outboxRepo).
		WithAuditTrailRepo(auditTrailRepo)
	productHandler := httpadapter.NewProductHandler(listProductsUseCase, createProductUseCase, updateProductUseCase, deleteProductUseCase, productRepo)
	warehouseHandler := httpadapter.NewWarehouseHandler(manageStockUseCase, warehouseRepo)
	routeTrackingUseCase := application.NewGetRouteTrackingUseCase(staffRepo, territoryRepo, storeRepo, visitRepo)
	routeHandler := httpadapter.NewRouteHandler(routeTrackingUseCase)

	// Conflict Repository & Sync Batch Use Case (Fase 6)
	conflictRepo := postgresadapter.NewConflictRepository(db)
	syncBatchUseCase := application.NewSyncBatchUseCase(visitRepo, orderRepo, storeRepo, productRepo, conflictRepo).
		WithInventory(warehouseRepo, inventoryClient).
		WithAI(aiClient).
		WithAuditTrail(auditTrailRepo).
		WithStaff(staffRepo)
	syncHandler := httpadapter.NewSyncHandler(syncBatchUseCase)

	// MongoDB Connection & Repositories (Fase 7 - Catalog & Reporting)
	mongoURI := getEnv("MONGODB_URI", "mongodb://localhost:27017")
	var catalogRepo domain.CatalogRepository
	var reportRepo domain.ReportRepository

	mongoClient, err := mongoadapter.NewMongoClient(mongoURI, "routeforce")
	if err != nil {
		log.Printf("[OrderService] Warning: failed to connect to MongoDB at %s: %v (running with Postgres fallback for read model)", mongoURI, err)
	} else {
		defer mongoClient.Close()
		catalogRepo = mongoadapter.NewCatalogMongoRepository(mongoClient.Database)
		reportRepo = mongoadapter.NewReportMongoRepository(mongoClient.Database)
		log.Printf("[OrderService] Connected to MongoDB at %s (database: routeforce)", mongoURI)
	}

	reportAggregatorRepo := postgresadapter.NewReportAggregatorRepository(db)
	generateReportUseCase := application.NewGenerateTerritoryReportUseCase(reportAggregatorRepo, reportRepo)
	getReportUseCase := application.NewGetTerritoryReportUseCase(reportRepo, generateReportUseCase)
	getCatalogUseCase := application.NewGetCatalogUseCase(catalogRepo, productRepo)

	reportHandler := httpadapter.NewReportHandler(getReportUseCase, generateReportUseCase)
	catalogHandler := httpadapter.NewCatalogHandler(getCatalogUseCase)

	// gRPC Server setup
	grpcListener, err := net.Listen("tcp", fmt.Sprintf(":%s", grpcPort))
	if err != nil {
		log.Fatalf("[OrderService] Failed to listen on gRPC port %s: %v", grpcPort, err)
	}

	grpcServer := grpc.NewServer(
		grpc.StatsHandler(otelgrpc.NewServerHandler()),
	)
	orderv1.RegisterOrderServiceServer(grpcServer, orderServer)
	reflection.Register(grpcServer) // Enable gRPC server reflection for grpcurl / testing

	// HTTP Server & Routes setup (Go Fiber REST API & RBAC)
	app := fiber.New(fiber.Config{
		DisableStartupMessage: true,
		AppName:               "RouteForce OrderService",
		ReadBufferSize:        32 * 1024,
	})

	// 1. Global Middlewares
	app.Use(recover.New())
	app.Use(otelfiber.Middleware())
	app.Use(httpadapter.TraceIDMiddleware())

	// CORS Middleware
	corsOrigins := getEnv("CORS_ALLOWED_ORIGINS", "*")
	if corsOrigins == "" {
		corsOrigins = "*"
	}
	app.Use(cors.New(cors.Config{
		AllowOrigins: corsOrigins,
		AllowHeaders: "Origin, Content-Type, Accept, Authorization, Idempotency-Key, X-Idempotency-Key",
		AllowMethods: "GET, POST, PUT, DELETE, OPTIONS",
	}))

	// 2. Healthcheck, Liveness, and Readiness probes
	healthCheckHandler := func(c *fiber.Ctx) error {
		if err := db.Ping(); err != nil {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
				"status": "unhealthy",
				"error":  "database unreachable",
			})
		}
		return c.Status(fiber.StatusOK).JSON(fiber.Map{
			"status":    "healthy",
			"service":   "order-service",
			"timestamp": time.Now().UTC().Format(time.RFC3339),
		})
	}
	app.Get("/health", healthCheckHandler)
	app.Get("/healthz", healthCheckHandler)
	app.Get("/api/health", healthCheckHandler)
	app.Get("/api/healthz", healthCheckHandler)
	app.Get("/livez", func(c *fiber.Ctx) error {
		return c.Status(fiber.StatusOK).JSON(fiber.Map{"status": "alive"})
	})
	app.Get("/readyz", healthCheckHandler)

	// Rate Limiter for Login (Brute-force protection)
	loginLimiter := limiter.New(limiter.Config{
		Max:        5,
		Expiration: 10 * time.Second,
		LimitReached: func(c *fiber.Ctx) error {
			return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{
				"error": "too many requests, please slow down",
			})
		},
	})

	// 3. API V1 Routes
	api := app.Group("/api/v1")

	// Auth routes
	api.Post("/auth/login", loginLimiter, authHandler.HandleLogin)

	// Protected Guards
	authMiddleware := httpadapter.AuthMiddleware(tokenService)
	supervisorOwnerGuard := httpadapter.RequireRole(domain.RoleSupervisor, domain.RoleOwner)
	salesRepGuard := httpadapter.RequireRole(domain.RoleSalesRep)

	// Staff profile
	api.Get("/staff/profile", authMiddleware, authHandler.HandleProfile)

	// Stores Management (Supervisor & Owner only)
	stores := api.Group("/stores", authMiddleware, supervisorOwnerGuard)
	stores.Get("/", storeHandler.ListStores)
	stores.Post("/", storeHandler.CreateStore)
	stores.Get("/:id", storeHandler.GetStore)
	stores.Put("/:id", storeHandler.UpdateStore)
	stores.Delete("/:id", storeHandler.DeleteStore)
	stores.Post("/:id/assign", storeHandler.AssignStore)

	// Territories Management (Supervisor & Owner only)
	territories := api.Group("/territories", authMiddleware, supervisorOwnerGuard)
	territories.Get("/", storeHandler.ListTerritories)
	territories.Post("/", storeHandler.CreateTerritory)
	territories.Put("/:id", storeHandler.UpdateTerritory)
	territories.Delete("/:id", storeHandler.DeleteTerritory)

	// Staff listing
	api.Get("/staff", authMiddleware, supervisorOwnerGuard, storeHandler.ListStaff)

	// Routes & Tracking
	api.Get("/routes/today", authMiddleware, salesRepGuard, authHandler.HandleRoutesToday)
	api.Get("/routes/tracking", authMiddleware, supervisorOwnerGuard, routeHandler.HandleTracking)

	// Visits
	visits := api.Group("/visits", authMiddleware)
	visits.Post("/checkin", salesRepGuard, visitHandler.Checkin)
	visits.Get("/today", salesRepGuard, visitHandler.GetTodayVisits)
	visits.Get("/:id", visitHandler.GetVisitByID)
	visits.Post("/:id/checkout", visitHandler.Checkout)

	// Products
	products := api.Group("/products", authMiddleware)
	products.Get("/", productHandler.ListProducts)
	products.Post("/", supervisorOwnerGuard, productHandler.CreateProduct)
	products.Get("/:id", productHandler.GetProduct)
	products.Put("/:id", supervisorOwnerGuard, productHandler.UpdateProduct)
	products.Delete("/:id", supervisorOwnerGuard, productHandler.DeleteProduct)

	// Orders
	orders := api.Group("/orders", authMiddleware)
	orders.Get("/", orderHandler.ListOrders)
	orders.Post("/", orderHandler.CreateOrder)
	orders.Get("/:id", orderHandler.GetOrderByID)
	orders.Put("/:id", orderHandler.UpdateOrder)
	orders.Post("/:id/cancel", orderHandler.CancelOrder)
	orders.Post("/:id/approve", orderHandler.ApproveOrder)
	orders.Post("/:id/reject", orderHandler.RejectOrder)
	orders.Get("/:id/audit-trail", orderHandler.GetAuditTrail)
	orders.Get("/:id/invoice", orderHandler.GetInvoiceMetadata)
	orders.Get("/:id/invoice/download", orderHandler.DownloadInvoicePDF)
	orders.Post("/:id/invoice/regenerate", supervisorOwnerGuard, orderHandler.RegenerateInvoice)

	// Warehouses (Warehouse Staff, Supervisor & Owner)
	warehouseGuard := httpadapter.RequireRole(domain.RoleWarehouseStaff, domain.RoleSupervisor, domain.RoleOwner)
	warehouses := api.Group("/warehouses", authMiddleware, warehouseGuard)
	warehouses.Get("/", warehouseHandler.ListWarehouses)
	warehouses.Get("/:id", warehouseHandler.GetWarehouse)
	warehouses.Get("/:id/stocks", warehouseHandler.ListWarehouseStocks)
	warehouses.Post("/:id/stocks/adjust", warehouseHandler.AdjustStock)

	// Batch Sync (Offline Field Client)
	syncGuard := httpadapter.RequireRole(domain.RoleSalesRep, domain.RoleSupervisor, domain.RoleOwner)
	api.Post("/sync/batch", authMiddleware, syncGuard, syncHandler.HandleSyncBatch)

	// Catalog & Reports (MongoDB Read Model)
	api.Get("/catalog/products", authMiddleware, catalogHandler.HandleGetCatalog)
	api.Get("/reports/territory", authMiddleware, supervisorOwnerGuard, reportHandler.HandleTerritoryReports)

	// Payment & Collection Tracking
	paymentRepo := postgresadapter.NewPaymentPostgresRepository(db)
	recordPaymentUseCase := application.NewRecordPaymentUseCase(paymentRepo, orderRepo)
	paymentHandler := httpadapter.NewPaymentHandler(recordPaymentUseCase, paymentRepo)

	api.Post("/payments/collect", authMiddleware, paymentHandler.HandleCollectPayment)
	api.Get("/payments/orders/:id", authMiddleware, paymentHandler.HandleOrderPayments)
	api.Post("/webhooks/payment", paymentHandler.HandlePaymentWebhook)

	// Start servers in goroutines
	go func() {
		log.Printf("[OrderService] gRPC server listening on port :%s\n", grpcPort)
		if err := grpcServer.Serve(grpcListener); err != nil && err != grpc.ErrServerStopped {
			log.Fatalf("[OrderService] gRPC server error: %v", err)
		}
	}()

	go func() {
		log.Printf("[OrderService] HTTP server (Fiber) listening on port :%s\n", httpPort)
		if err := app.Listen(fmt.Sprintf(":%s", httpPort)); err != nil {
			log.Fatalf("[OrderService] HTTP server error: %v", err)
		}
	}()

	// Graceful shutdown listener
	stopChan := make(chan os.Signal, 1)
	signal.Notify(stopChan, os.Interrupt, syscall.SIGTERM)
	sig := <-stopChan
	log.Printf("[OrderService] Received shutdown signal (%s), terminating gracefully...\n", sig)

	// Stop gRPC server
	grpcServer.GracefulStop()

	// Stop Fiber HTTP server
	if err := app.ShutdownWithTimeout(5 * time.Second); err != nil {
		log.Printf("[OrderService] HTTP server shutdown error: %v\n", err)
	}

	log.Println("[OrderService] Service stopped cleanly")
}
