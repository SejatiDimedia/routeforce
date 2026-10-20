package inventory

import (
	"context"
	"fmt"

	"go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"

	inventoryv1 "routeforce/order-service/gen/proto/inventory/v1"
	"routeforce/order-service/internal/domain"
)

type InventoryGrpcClient struct {
	client inventoryv1.InventoryServiceClient
	conn   *grpc.ClientConn
}

// NewInventoryGrpcClient membuat koneksi gRPC ke Inventory Service
// Tugas Anda:
// 1. Buat connection gRPC menggunakan `grpc.NewClient(addr, ...)`
//   - Gunakan transport credentials insecure: `grpc.WithTransportCredentials(insecure.NewCredentials())`
//   - (Opsional) Tambahkan stats handler OTel: `grpc.WithStatsHandler(otelgrpc.NewClientHandler())`
//
// 2. Bungkus conn ke dalam generated protobuf client: `inventoryv1.NewInventoryServiceClient(conn)`
// 3. Kembalikan struct InventoryGrpcClient
func NewInventoryGrpcClient(addr string) (*InventoryGrpcClient, error) {
	// TODO 1: Implementasikan inisialisasi koneksi gRPC di sini
	conn, err := grpc.NewClient(addr, grpc.WithTransportCredentials(insecure.NewCredentials()), grpc.WithStatsHandler(otelgrpc.NewClientHandler()))

	if err != nil {
		return nil, fmt.Errorf("Failed to dial inventory service at %s: %w", addr, err)
	}

	return &InventoryGrpcClient{
		client: inventoryv1.NewInventoryServiceClient(conn),
		conn:   conn,
	}, nil
}

func (c *InventoryGrpcClient) Close() error {
	if c.conn != nil {
		return c.conn.Close()
	}
	return nil
}

// ReserveStock memanggil RPC ReserveStock pada inventory-service
// Input:
//   - ctx: context untuk deadline / tracing
//   - orderID: ID order yang mereservasi stok
//   - warehouseID: ID gudang tempat alokasi stok
//   - items: slice []domain.InventoryStockItem (ProductID string, Qty float64)
//   - ttlSeconds: durasi reservasi (misal 1800 detik / 30 menit)
//
// Output:
//   - success: bool apakah alokasi berhasil
//   - reason: string alasan jika gagal (misal "insufficient available stock")
//   - err: error RPC jika terjadi kendala jaringan/koneksi
func (c *InventoryGrpcClient) ReserveStock(ctx context.Context, orderID, warehouseID string, items []domain.InventoryStockItem, ttlSeconds int) (bool, string, error) {
	reqItems := make([]*inventoryv1.StockItem, len(items))
	for i, item := range items {
		reqItems[i] = &inventoryv1.StockItem{
			ProductId: item.ProductID,
			Qty:       item.Qty,
		}
	}

	res, err := c.client.ReserveStock(ctx, &inventoryv1.ReserveStockRequest{
		OrderId:     orderID,
		WarehouseId: warehouseID,
		Items:       reqItems,
		TtlSeconds:  int32(ttlSeconds),
	})

	if err != nil {
		return false, "", err
	}

	return res.Success, res.Reason, nil
}

// ConfirmStock memanggil RPC ConfirmStock saat order disetujui (approval)
// Input: orderID
// Output: success (bool), reason (string), err (error)
func (c *InventoryGrpcClient) ConfirmStock(ctx context.Context, orderID string) (bool, string, error) {
	res, err := c.client.ConfirmStock(ctx, &inventoryv1.ConfirmStockRequest{
		OrderId: orderID,
	})

	if err != nil {
		return false, "", err
	}

	return res.Success, res.Reason, nil
}

// ReleaseStock memanggil RPC ReleaseStock saat order dibatalkan (cancel)
// Input: orderID, reason
// Output: success (bool), err (error)
func (c *InventoryGrpcClient) ReleaseStock(ctx context.Context, orderID, reason string) (bool, error) {
	res, err := c.client.ReleaseStock(ctx, &inventoryv1.ReleaseStockRequest{
		OrderId: orderID,
		Reason:  reason,
	})

	if err != nil {
		return false, err
	}

	return res.Success, nil
}
