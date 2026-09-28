package main

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	_ "github.com/lib/pq"
	"go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc"
	"google.golang.org/grpc"
	"google.golang.org/grpc/reflection"

	orderv1 "routeforce/order-service/gen/proto/order/v1"
	grpcadapter "routeforce/order-service/internal/adapter/inbound/grpc"
	httpadapter "routeforce/order-service/internal/adapter/inbound/http"
	aiadapter "routeforce/order-service/internal/adapter/outbound/ai"
	inventoryadapter "routeforce/order-service/internal/adapter/outbound/inventory"
	jwtadapter "routeforce/order-service/internal/adapter/outbound/jwt"
	postgresadapter "routeforce/order-service/internal/adapter/outbound/postgres"
	rabbitmqadapter "routeforce/order-service/internal/adapter/outbound/rabbitmq"
	mongoadapter "routeforce/order-service/internal/adapter/outbound/mongo"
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
	inventoryAddr := getEnv("INVENTORY_GRPC_ADDR", "localhost:50052")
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
	aiAddr := getEnv("AI_GRPC_ADDR", "localhost:50053")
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
	approveOrderUseCase := application.NewApproveOrderUseCase(orderRepo).WithProductRepo(productRepo)
	orderServer := grpcadapter.NewOrderServer(createOrderUseCase, orderRepo)
	authHandler := httpadapter.NewAuthHandler(loginUseCase, assignStoreUseCase, storeRepo)
	storeHandler := httpadapter.NewStoreHandler(createStoreUseCase, updateStoreUseCase, assignStoreUseCase, deleteStoreUseCase, storeRepo, territoryRepo, staffRepo).
		WithTerritoryUseCases(createTerritoryUseCase, updateTerritoryUseCase, deleteTerritoryUseCase, listTerritoriesUseCase)
	visitHandler := httpadapter.NewVisitHandler(checkinVisitUseCase, checkoutVisitUseCase, getVisitsUseCase)
	orderHandler := httpadapter.NewOrderHandler(createOrderUseCase, getOrderUseCase, listOrdersUseCase, updateOrderUseCase, cancelOrderUseCase).
		WithApproveOrder(approveOrderUseCase)
	productHandler := httpadapter.NewProductHandler(listProductsUseCase, createProductUseCase, updateProductUseCase, deleteProductUseCase, productRepo)
	warehouseHandler := httpadapter.NewWarehouseHandler(manageStockUseCase, warehouseRepo)
	routeTrackingUseCase := application.NewGetRouteTrackingUseCase(staffRepo, territoryRepo, storeRepo, visitRepo)
	routeHandler := httpadapter.NewRouteHandler(routeTrackingUseCase)

	// Conflict Repository & Sync Batch Use Case (Fase 6)
	conflictRepo := postgresadapter.NewConflictRepository(db)
	syncBatchUseCase := application.NewSyncBatchUseCase(visitRepo, orderRepo, storeRepo, productRepo, conflictRepo).
		WithInventory(warehouseRepo, inventoryClient).
		WithAI(aiClient)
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

	// HTTP Server & Routes setup (REST API & RBAC Middleware)
	httpMux := http.NewServeMux()

	// 1. Healthcheck, Liveness, and Readiness probes
	healthCheckHandler := func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if err := db.Ping(); err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			w.Write([]byte(`{"status":"unhealthy","error":"database unreachable"}`))
			return
		}
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"healthy","service":"order-service","timestamp":"` + time.Now().UTC().Format(time.RFC3339) + `"}`))
	}
	httpMux.HandleFunc("/health", healthCheckHandler)
	httpMux.HandleFunc("/healthz", healthCheckHandler)
	httpMux.HandleFunc("/api/health", healthCheckHandler)
	httpMux.HandleFunc("/api/healthz", healthCheckHandler)
	httpMux.HandleFunc("/livez", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"alive"}`))
	})
	httpMux.HandleFunc("/readyz", healthCheckHandler)

	// Rate Limiting (Brute-force protection for Auth + Global DDoS protection)
	loginRateLimiter := httpadapter.NewIPRateLimiter(0.5, 5) // Login: 5 burst, max 0.5 rps
	globalRateLimiter := httpadapter.NewIPRateLimiter(100.0, 200)

	// 2. Auth routes
	httpMux.Handle("/api/v1/auth/login", loginRateLimiter.Middleware(http.HandlerFunc(authHandler.HandleLogin)))

	// 3. Protected Profile route (Any authenticated staff)
	authMiddleware := httpadapter.AuthMiddleware(tokenService)
	httpMux.Handle("/api/v1/staff/profile", authMiddleware(http.HandlerFunc(authHandler.HandleProfile)))

	// 4. Protected Store Management (Supervisor & Owner only)
	supervisorOwnerGuard := httpadapter.RequireRole(domain.RoleSupervisor, domain.RoleOwner)
	httpMux.Handle("/api/v1/stores", authMiddleware(supervisorOwnerGuard(http.HandlerFunc(storeHandler.HandleStores))))
	httpMux.Handle("/api/v1/stores/", authMiddleware(supervisorOwnerGuard(http.HandlerFunc(storeHandler.HandleStores))))
	httpMux.Handle("/api/v1/territories", authMiddleware(supervisorOwnerGuard(http.HandlerFunc(storeHandler.HandleTerritories))))
	httpMux.Handle("/api/v1/territories/", authMiddleware(supervisorOwnerGuard(http.HandlerFunc(storeHandler.HandleTerritories))))
	httpMux.Handle("/api/v1/staff", authMiddleware(supervisorOwnerGuard(http.HandlerFunc(storeHandler.HandleStaff))))

	// 5. Protected Routes (Sales Rep & Supervisor Tracking)
	salesRepGuard := httpadapter.RequireRole(domain.RoleSalesRep)
	httpMux.Handle("/api/v1/routes/today", authMiddleware(salesRepGuard(http.HandlerFunc(authHandler.HandleRoutesToday))))
	httpMux.Handle("/api/v1/routes/tracking", authMiddleware(supervisorOwnerGuard(http.HandlerFunc(routeHandler.HandleTracking))))

	// 6. Protected Visit & Check-in routes
	httpMux.Handle("/api/v1/visits/checkin", authMiddleware(salesRepGuard(http.HandlerFunc(visitHandler.HandleCheckin))))
	httpMux.Handle("/api/v1/visits/today", authMiddleware(salesRepGuard(http.HandlerFunc(visitHandler.HandleGetTodayVisits))))
	httpMux.Handle("/api/v1/visits/", authMiddleware(http.HandlerFunc(visitHandler.HandleVisitRoute)))

	// 7. Protected Product & Order routes (Fase 3 & Master Data)
	httpMux.Handle("/api/v1/products", authMiddleware(http.HandlerFunc(productHandler.HandleProducts)))
	httpMux.Handle("/api/v1/products/", authMiddleware(http.HandlerFunc(productHandler.HandleProducts)))
	httpMux.Handle("/api/v1/orders", authMiddleware(http.HandlerFunc(orderHandler.HandleOrders)))
	httpMux.Handle("/api/v1/orders/", authMiddleware(http.HandlerFunc(orderHandler.HandleOrderRoute)))

	// Protected Warehouse & Stock Management routes (Supervisor & Owner)
	httpMux.Handle("/api/v1/warehouses", authMiddleware(supervisorOwnerGuard(http.HandlerFunc(warehouseHandler.HandleWarehouses))))
	httpMux.Handle("/api/v1/warehouses/", authMiddleware(supervisorOwnerGuard(http.HandlerFunc(warehouseHandler.HandleWarehouses))))

	// 8. Protected Batch Sync route (Fase 6)
	syncGuard := httpadapter.RequireRole(domain.RoleSalesRep, domain.RoleSupervisor, domain.RoleOwner)
	httpMux.Handle("/api/v1/sync/batch", authMiddleware(syncGuard(http.HandlerFunc(syncHandler.HandleSyncBatch))))

	// 9. Protected Catalog & Reports routes (Fase 7 - MongoDB Read Model)
	httpMux.Handle("/api/v1/catalog/products", authMiddleware(http.HandlerFunc(catalogHandler.HandleGetCatalog)))
	httpMux.Handle("/api/v1/reports/territory", authMiddleware(supervisorOwnerGuard(http.HandlerFunc(reportHandler.HandleTerritoryReports))))

	// 10. Payment & Collection routes (Fase 8 - Payment/Collection Tracking)
	paymentRepo := postgresadapter.NewPaymentPostgresRepository(db)
	recordPaymentUseCase := application.NewRecordPaymentUseCase(paymentRepo, orderRepo)
	paymentHandler := httpadapter.NewPaymentHandler(recordPaymentUseCase, paymentRepo)

	httpMux.Handle("/api/v1/payments/collect", authMiddleware(http.HandlerFunc(paymentHandler.HandleCollectPayment)))
	httpMux.Handle("/api/v1/payments/orders/", authMiddleware(http.HandlerFunc(paymentHandler.HandleOrderPayments)))
	httpMux.HandleFunc("/api/v1/webhooks/payment", paymentHandler.HandlePaymentWebhook)


	corsOrigins := getEnv("CORS_ALLOWED_ORIGINS", "")
	corsMiddleware := httpadapter.NewCORSMiddleware(corsOrigins)

	httpServer := &http.Server{
		Addr:    fmt.Sprintf(":%s", httpPort),
		Handler: httpadapter.TracingMiddleware(corsMiddleware(globalRateLimiter.Middleware(httpMux))),
	}

	// Start servers in goroutines
	go func() {
		log.Printf("[OrderService] gRPC server listening on port :%s\n", grpcPort)
		if err := grpcServer.Serve(grpcListener); err != nil && err != grpc.ErrServerStopped {
			log.Fatalf("[OrderService] gRPC server error: %v", err)
		}
	}()

	go func() {
		log.Printf("[OrderService] HTTP server listening on port :%s\n", httpPort)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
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

	// Stop HTTP server
	ctxShutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := httpServer.Shutdown(ctxShutdown); err != nil {
		log.Printf("[OrderService] HTTP server shutdown error: %v\n", err)
	}

	log.Println("[OrderService] Service stopped cleanly")
}
