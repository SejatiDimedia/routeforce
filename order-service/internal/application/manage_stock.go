package application

import (
	"context"
	"errors"
	"strings"

	"routeforce/order-service/internal/domain"
)

type AdjustStockInput struct {
	WarehouseID string  `json:"warehouse_id"`
	ProductID   string  `json:"product_id"`
	DeltaQty    float64 `json:"delta_qty"`
	Type        string  `json:"type"`   // "in" (restock), "adjustment", "out"
	Reason      string  `json:"reason"` // audit trail note
}

type ManageStockUseCase struct {
	warehouseRepo domain.WarehouseRepository
	productRepo   domain.ProductRepository
}

func NewManageStockUseCase(
	warehouseRepo domain.WarehouseRepository,
	productRepo domain.ProductRepository,
) *ManageStockUseCase {
	return &ManageStockUseCase{
		warehouseRepo: warehouseRepo,
		productRepo:   productRepo,
	}
}

func (uc *ManageStockUseCase) ListWarehouses(ctx context.Context) ([]*domain.Warehouse, error) {
	return uc.warehouseRepo.FindAll(ctx)
}

func (uc *ManageStockUseCase) ListWarehouseStocks(ctx context.Context, warehouseID string) ([]*domain.WarehouseStockItem, error) {
	warehouseID = strings.TrimSpace(warehouseID)
	if warehouseID == "" {
		return nil, errors.New("warehouse_id is required")
	}
	return uc.warehouseRepo.ListWarehouseStocks(ctx, warehouseID)
}

func (uc *ManageStockUseCase) AdjustStock(ctx context.Context, input AdjustStockInput) (*domain.WarehouseStockItem, error) {
	warehouseID := strings.TrimSpace(input.WarehouseID)
	productID := strings.TrimSpace(input.ProductID)
	if warehouseID == "" {
		return nil, errors.New("warehouse_id is required")
	}
	if productID == "" {
		return nil, errors.New("product_id is required")
	}

	return uc.warehouseRepo.AdjustStock(
		ctx,
		warehouseID,
		productID,
		input.DeltaQty,
		input.Type,
		input.Reason,
	)
}
