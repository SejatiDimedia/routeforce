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

func NewInventoryGrpcClient(addr string) (*InventoryGrpcClient, error) {
	conn, err := grpc.NewClient(
		addr,
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithStatsHandler(otelgrpc.NewClientHandler()),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to dial inventory service at %s: %w", addr, err)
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

func (c *InventoryGrpcClient) ConfirmStock(ctx context.Context, orderID string) (bool, string, error) {
	res, err := c.client.ConfirmStock(ctx, &inventoryv1.ConfirmStockRequest{
		OrderId: orderID,
	})
	if err != nil {
		return false, "", err
	}

	return res.Success, res.Reason, nil
}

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
