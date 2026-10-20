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
	"github.com/redis/go-redis/v9"
	"go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc"
	"google.golang.org/grpc"
	"google.golang.org/grpc/reflection"

	inventoryv1 "routeforce/inventory-service/gen/proto/inventory/v1"
	grpcadapter "routeforce/inventory-service/internal/adapter/inbound/grpc"
	httpadapter "routeforce/inventory-service/internal/adapter/inbound/http"
	rabbitmqadapter "routeforce/inventory-service/internal/adapter/inbound/rabbitmq"
	postgresadapter "routeforce/inventory-service/internal/adapter/outbound/postgres"
	redisadapter "routeforce/inventory-service/internal/adapter/outbound/redis"
	"routeforce/inventory-service/internal/application"
	"routeforce/inventory-service/pkg/telemetry"
)

func main() {
	// 0. Initialize OpenTelemetry Distributed Tracing
	otelEndpoint := getEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "")
	otelEnabled := getEnv("OTEL_ENABLED", "true") == "true"
	serviceName := getEnv("OTEL_SERVICE_NAME", "inventory-service")
	appEnv := getEnv("APP_ENV", "development")

	shutdownTracer, err := telemetry.InitTracer(context.Background(), telemetry.Config{
		ServiceName: serviceName,
		Endpoint:    otelEndpoint,
		Environment: appEnv,
		Enabled:     otelEnabled,
	})
	if err != nil {
		log.Printf("[inventory-service] Telemetry init error: %v", err)
	} else {
		defer func() {
			shutdownCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
			defer cancel()
			if err := shutdownTracer(shutdownCtx); err != nil {
				log.Printf("[inventory-service] Telemetry shutdown error: %v", err)
			}
		}()
	}

	dbURL := getEnv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/routeforce?sslmode=disable")
	redisAddr := getEnv("REDIS_ADDR", "localhost:6379")
	grpcPort := getEnv("GRPC_PORT", "50052")
	httpPort := getEnv("HTTP_PORT", "8082")

	// 1. Database Connection
	db, err := sql.Open("postgres", dbURL)
	if err != nil {
		log.Fatalf("failed to open database: %v", err)
	}
	defer db.Close()

	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(5 * time.Minute)

	if err := db.Ping(); err != nil {
		log.Fatalf("failed to connect to database: %v", err)
	}
	log.Printf("[inventory-service] Connected to PostgreSQL at %s", dbURL)

	// 2. Redis Connection
	rdb := redis.NewClient(&redis.Options{
		Addr: redisAddr,
	})
	defer rdb.Close()

	pingCtx, pingCancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer pingCancel()
	if err := rdb.Ping(pingCtx).Err(); err != nil {
		log.Fatalf("failed to connect to Redis at %s: %v", redisAddr, err)
	}
	log.Printf("[inventory-service] Connected to Redis at %s", redisAddr)

	// 3. Dependency Injection
	stockRepo := postgresadapter.NewStockPostgresRepository(db)
	lockMgr := redisadapter.NewRedisLockManager(rdb)

	reserveUC := application.NewReserveStockUseCase(stockRepo, lockMgr)
	confirmUC := application.NewConfirmStockUseCase(stockRepo, lockMgr)
	releaseUC := application.NewReleaseStockUseCase(stockRepo)
	getStockUC := application.NewGetStockUseCase(stockRepo)

	// 4. Inbound gRPC Server
	grpcServer := grpc.NewServer(
		grpc.StatsHandler(otelgrpc.NewServerHandler()),
	)
	inventoryGrpcServer := grpcadapter.NewInventoryGrpcServer(reserveUC, confirmUC, releaseUC, getStockUC)
	inventoryv1.RegisterInventoryServiceServer(grpcServer, inventoryGrpcServer)
	reflection.Register(grpcServer)

	lis, err := net.Listen("tcp", fmt.Sprintf(":%s", grpcPort))
	if err != nil {
		log.Fatalf("failed to listen on gRPC port %s: %v", grpcPort, err)
	}

	go func() {
		log.Printf("[inventory-service] gRPC server running on :%s", grpcPort)
		if err := grpcServer.Serve(lis); err != nil {
			log.Fatalf("gRPC server failed: %v", err)
		}
	}()

	// 5. RabbitMQ Consumer for Order Events & Notification Service
	rabbitURL := getEnv("RABBITMQ_URL", "amqp://guest:guest@localhost:5672/")
	notifService := application.NewWarehouseNotificationService(100)

	workerCtx, workerCancel := context.WithCancel(context.Background())
	defer workerCancel()

	orderConsumer := rabbitmqadapter.NewOrderConsumer(
		rabbitURL,
		"routeforce.events",
		"warehouse.order.notifications",
		[]string{"order.created", "order.confirmed", "order.cancelled"},
		notifService,
	)
	go orderConsumer.Start(workerCtx)

	// 6. Inbound HTTP REST Server
	mux := http.NewServeMux()
	httpHandler := httpadapter.NewInventoryHttpHandler(stockRepo, reserveUC, confirmUC, releaseUC, getStockUC).
		WithNotificationService(notifService)
	httpHandler.RegisterRoutes(mux)

	httpServer := &http.Server{
		Addr:    fmt.Sprintf(":%s", httpPort),
		Handler: mux,
	}

	go func() {
		log.Printf("[inventory-service] HTTP server running on :%s", httpPort)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("HTTP server failed: %v", err)
		}
	}()

	// 7. Graceful Shutdown
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("[inventory-service] Shutting down gracefully...")

	workerCancel()
	grpcServer.GracefulStop()

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := httpServer.Shutdown(shutdownCtx); err != nil {
		log.Printf("HTTP shutdown error: %v", err)
	}

	log.Println("[inventory-service] Server stopped.")
}

func getEnv(key, defaultVal string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultVal
}
