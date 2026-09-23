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
	"google.golang.org/grpc"
	"google.golang.org/grpc/reflection"

	orderv1 "routeforce/order-service/gen/proto/order/v1"
	grpcadapter "routeforce/order-service/internal/adapter/inbound/grpc"
	postgresadapter "routeforce/order-service/internal/adapter/outbound/postgres"
	"routeforce/order-service/internal/application"
)

func getEnv(key, defaultVal string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultVal
}

func main() {
	log.Println("[OrderService] Starting service initialization...")

	dbURL := getEnv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/routeforce?sslmode=disable")
	grpcPort := getEnv("GRPC_PORT", "50051")
	httpPort := getEnv("HTTP_PORT", "8081")

	// Connect to PostgreSQL with exponential backoff retry
	var db *sql.DB
	var err error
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

	// Dependency Injection (Hexagonal Architecture wiring)
	// Outbound adapter
	orderRepo := postgresadapter.NewOrderRepository(db)

	// Application Use Case (depends on domain interfaces)
	createOrderUseCase := application.NewCreateOrderUseCase(orderRepo, orderRepo)

	// Inbound gRPC Adapter
	orderServer := grpcadapter.NewOrderServer(createOrderUseCase, orderRepo)

	// gRPC Server setup
	grpcListener, err := net.Listen("tcp", fmt.Sprintf(":%s", grpcPort))
	if err != nil {
		log.Fatalf("[OrderService] Failed to listen on gRPC port %s: %v", grpcPort, err)
	}

	grpcServer := grpc.NewServer()
	orderv1.RegisterOrderServiceServer(grpcServer, orderServer)
	reflection.Register(grpcServer) // Enable gRPC server reflection for grpcurl / testing

	// HTTP Server setup (health checks & readiness)
	httpMux := http.NewServeMux()
	httpMux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		if err := db.Ping(); err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			w.Write([]byte(`{"status":"database unreachable"}`))
			return
		}
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"healthy"}`))
	})

	httpServer := &http.Server{
		Addr:    fmt.Sprintf(":%s", httpPort),
		Handler: httpMux,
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
