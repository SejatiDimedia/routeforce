package grpc

import (
	"context"

	inventoryv1 "routeforce/inventory-service/gen/proto/inventory/v1"
	"routeforce/inventory-service/internal/application"
)

// InventoryGrpcServer mengimplementasikan gRPC interface yang di-generate oleh protoc:
// inventoryv1.InventoryServiceServer
type InventoryGrpcServer struct {
	inventoryv1.UnimplementedInventoryServiceServer
	reserveUC  *application.ReserveStockUseCase
	confirmUC  *application.ConfirmStockUseCase
	releaseUC  *application.ReleaseStockUseCase
	getStockUC *application.GetStockUseCase
}

func NewInventoryGrpcServer(
	reserveUC *application.ReserveStockUseCase,
	confirmUC *application.ConfirmStockUseCase,
	releaseUC *application.ReleaseStockUseCase,
	getStockUC *application.GetStockUseCase,
) *InventoryGrpcServer {
	return &InventoryGrpcServer{
		reserveUC:  reserveUC,
		confirmUC:  confirmUC,
		releaseUC:  releaseUC,
		getStockUC: getStockUC,
	}
}

// ReserveStock menerima panggilan RPC gRPC dari order-service untuk mereservasi stok
// Tugas Anda:
// 1. Unpack req.Items []*inventoryv1.StockItem menjadi slice []application.StockItemInput
// 2. Panggil usecase s.reserveUC.Execute(...)
// 3. Kembalikan &inventoryv1.ReserveStockResponse{ Success: ..., Reason: ... }
func (s *InventoryGrpcServer) ReserveStock(ctx context.Context, req *inventoryv1.ReserveStockRequest) (*inventoryv1.ReserveStockResponse, error) {
	items := make([]application.StockItemInput, len(req.Items))
	for i, item := range req.Items {
		items[i] = application.StockItemInput{
			ProductID: item.ProductId,
			Qty:       item.Qty,
		}
	}
	out, err := s.reserveUC.Execute(ctx, application.ReserveStockInput{
		OrderID:     req.OrderId,
		WarehouseID: req.WarehouseId,
		Items:       items,
		TTLSeconds:  int(req.TtlSeconds),
	})

	if err != nil && out == nil {
		return &inventoryv1.ReserveStockResponse{
			Success: false,
			Reason:  err.Error(),
		}, nil
	}

	return &inventoryv1.ReserveStockResponse{
		Success: out.Success,
		Reason:  out.Reason,
	}, nil
}

// ConfirmStock menerima panggilan RPC saat pesanan di-approve
// Tugas Anda:
// 1. Panggil s.confirmUC.Execute(ctx, application.ConfirmStockInput{ OrderID: req.OrderId })
// 2. Kembalikan &inventoryv1.ConfirmStockResponse{ Success: ..., Reason: ... }
func (s *InventoryGrpcServer) ConfirmStock(ctx context.Context, req *inventoryv1.ConfirmStockRequest) (*inventoryv1.ConfirmStockResponse, error) {
	out, err := s.confirmUC.Execute(ctx, application.ConfirmStockInput{
		OrderID: req.OrderId,
	})

	if err != nil && out == nil {
		return &inventoryv1.ConfirmStockResponse{
			Success: false,
			Reason:  err.Error(),
		}, nil
	}

	return &inventoryv1.ConfirmStockResponse{
		Success: out.Success,
		Reason:  out.Reason,
	}, nil

}

// ReleaseStock menerima panggilan RPC saat pesanan dibatalkan
// Tugas Anda:
// 1. Panggil s.releaseUC.Execute(ctx, application.ReleaseStockInput{ OrderID: req.OrderId, Reason: req.Reason })
// 2. Kembalikan &inventoryv1.ReleaseStockResponse{ Success: ... }
func (s *InventoryGrpcServer) ReleaseStock(ctx context.Context, req *inventoryv1.ReleaseStockRequest) (*inventoryv1.ReleaseStockResponse, error) {
	out, err := s.releaseUC.Execute(ctx, application.ReleaseStockInput{
		OrderID: req.OrderId,
		Reason:  req.Reason,
	})

	if err != nil && out == nil {
		return &inventoryv1.ReleaseStockResponse{
			Success: false,
			Reason:  err.Error(),
		}, nil
	}

	return &inventoryv1.ReleaseStockResponse{
		Success: out.Success,
		Reason:  out.Reason,
	}, nil
}

// GetStock mengecek saldo stok fisik dan ketersediaan stok
func (s *InventoryGrpcServer) GetStock(ctx context.Context, req *inventoryv1.GetStockRequest) (*inventoryv1.GetStockResponse, error) {
	out, err := s.getStockUC.Execute(ctx, application.GetStockInput{
		WarehouseID: req.WarehouseId,
		ProductID:   req.ProductId,
	})

	if err != nil {
		return nil, err
	}

	return &inventoryv1.GetStockResponse{
		WarehouseId:    out.WarehouseID,
		ProductId:      out.ProductID,
		CurrentStock:   out.CurrentStock,
		ReservedStock:  out.ReservedStock,
		AvailableStock: out.AvailableStock,
	}, nil
}
