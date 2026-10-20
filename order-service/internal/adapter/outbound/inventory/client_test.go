package inventory

import (
	"context"
	"net"
	"testing"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/test/bufconn"

	inventoryv1 "routeforce/order-service/gen/proto/inventory/v1"
	"routeforce/order-service/internal/domain"
)

const bufSize = 1024 * 1024

type mockInventoryServer struct {
	inventoryv1.UnimplementedInventoryServiceServer
	lastReserveReq *inventoryv1.ReserveStockRequest
	lastConfirmReq *inventoryv1.ConfirmStockRequest
	lastReleaseReq *inventoryv1.ReleaseStockRequest
}

func (m *mockInventoryServer) ReserveStock(ctx context.Context, req *inventoryv1.ReserveStockRequest) (*inventoryv1.ReserveStockResponse, error) {
	m.lastReserveReq = req
	return &inventoryv1.ReserveStockResponse{
		Success: true,
		Reason:  "Stock allocated successfully",
	}, nil
}

func (m *mockInventoryServer) ConfirmStock(ctx context.Context, req *inventoryv1.ConfirmStockRequest) (*inventoryv1.ConfirmStockResponse, error) {
	m.lastConfirmReq = req
	return &inventoryv1.ConfirmStockResponse{
		Success: true,
		Reason:  "Confirmed",
	}, nil
}

func (m *mockInventoryServer) ReleaseStock(ctx context.Context, req *inventoryv1.ReleaseStockRequest) (*inventoryv1.ReleaseStockResponse, error) {
	m.lastReleaseReq = req
	return &inventoryv1.ReleaseStockResponse{
		Success: true,
		Reason:  "Released",
	}, nil
}

func setupTestGRPCServer(t *testing.T) (*mockInventoryServer, *InventoryGrpcClient, func()) {
	lis := bufconn.Listen(bufSize)
	srv := grpc.NewServer()
	mockServer := &mockInventoryServer{}
	inventoryv1.RegisterInventoryServiceServer(srv, mockServer)

	go func() {
		if err := srv.Serve(lis); err != nil && err != grpc.ErrServerStopped {
			t.Errorf("Server error: %v", err)
		}
	}()

	bufDialer := func(context.Context, string) (net.Conn, error) {
		return lis.Dial()
	}

	conn, err := grpc.NewClient(
		"passthrough://bufnet",
		grpc.WithContextDialer(bufDialer),
		grpc.WithTransportCredentials(insecure.NewCredentials()),
	)
	if err != nil {
		t.Fatalf("Failed to dial bufnet: %v", err)
	}

	client := &InventoryGrpcClient{
		client: inventoryv1.NewInventoryServiceClient(conn),
		conn:   conn,
	}

	teardown := func() {
		_ = client.Close()
		srv.GracefulStop()
		_ = lis.Close()
	}

	return mockServer, client, teardown
}

func TestInventoryGrpcClient_ReserveStock(t *testing.T) {
	mockServer, client, teardown := setupTestGRPCServer(t)
	defer teardown()

	ctx := context.Background()
	items := []domain.InventoryStockItem{
		{ProductID: "prod-101", Qty: 5},
		{ProductID: "prod-102", Qty: 2},
	}

	success, reason, err := client.ReserveStock(ctx, "ord-123", "wh-01", items, 1800)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !success {
		t.Errorf("expected success true, got false")
	}
	if reason != "Stock allocated successfully" {
		t.Errorf("expected reason 'Stock allocated successfully', got %q", reason)
	}

	// Verify request received by server
	if mockServer.lastReserveReq == nil {
		t.Fatalf("server received nil request")
	}
	if mockServer.lastReserveReq.OrderId != "ord-123" {
		t.Errorf("expected OrderId ord-123, got %s", mockServer.lastReserveReq.OrderId)
	}
	if mockServer.lastReserveReq.WarehouseId != "wh-01" {
		t.Errorf("expected WarehouseId wh-01, got %s", mockServer.lastReserveReq.WarehouseId)
	}
	if len(mockServer.lastReserveReq.Items) != 2 {
		t.Fatalf("expected 2 items, got %d", len(mockServer.lastReserveReq.Items))
	}
	if mockServer.lastReserveReq.Items[0].ProductId != "prod-101" || mockServer.lastReserveReq.Items[0].Qty != 5 {
		t.Errorf("item 0 mismatch: %+v", mockServer.lastReserveReq.Items[0])
	}
	if mockServer.lastReserveReq.TtlSeconds != 1800 {
		t.Errorf("expected TtlSeconds 1800, got %d", mockServer.lastReserveReq.TtlSeconds)
	}
}

func TestInventoryGrpcClient_ConfirmStock(t *testing.T) {
	mockServer, client, teardown := setupTestGRPCServer(t)
	defer teardown()

	ctx := context.Background()
	success, reason, err := client.ConfirmStock(ctx, "ord-123")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !success {
		t.Errorf("expected success true, got false")
	}
	if reason != "Confirmed" {
		t.Errorf("expected reason 'Confirmed', got %q", reason)
	}

	if mockServer.lastConfirmReq == nil || mockServer.lastConfirmReq.OrderId != "ord-123" {
		t.Errorf("server did not receive expected request: %+v", mockServer.lastConfirmReq)
	}
}

func TestInventoryGrpcClient_ReleaseStock(t *testing.T) {
	mockServer, client, teardown := setupTestGRPCServer(t)
	defer teardown()

	ctx := context.Background()
	success, err := client.ReleaseStock(ctx, "ord-123", "Order cancelled by user")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !success {
		t.Errorf("expected success true, got false")
	}

	if mockServer.lastReleaseReq == nil || mockServer.lastReleaseReq.OrderId != "ord-123" || mockServer.lastReleaseReq.Reason != "Order cancelled by user" {
		t.Errorf("server did not receive expected request: %+v", mockServer.lastReleaseReq)
	}
}

func TestNewInventoryGrpcClient(t *testing.T) {
	client, err := NewInventoryGrpcClient("localhost:50051")
	if err != nil {
		t.Fatalf("unexpected error creating client: %v", err)
	}
	defer client.Close()
	if client.client == nil {
		t.Errorf("expected client.client not to be nil")
	}
}
