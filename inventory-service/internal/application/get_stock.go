package application

import (
	"context"
	"errors"
	"strings"

	"routeforce/inventory-service/internal/domain"
)

type GetStockInput struct {
	WarehouseID string
	ProductID   string
}

type GetStockOutput struct {
	WarehouseID   string
	ProductID     string
	CurrentStock  float64
	ReservedStock float64
	AvailableStock float64
}

type GetStockUseCase struct {
	stockRepo domain.StockRepository
}

func NewGetStockUseCase(stockRepo domain.StockRepository) *GetStockUseCase {
	return &GetStockUseCase{
		stockRepo: stockRepo,
	}
}

func (uc *GetStockUseCase) Execute(ctx context.Context, input GetStockInput) (*GetStockOutput, error) {
	if strings.TrimSpace(input.WarehouseID) == "" {
		return nil, errors.New("warehouse ID cannot be empty")
	}
	if strings.TrimSpace(input.ProductID) == "" {
		return nil, errors.New("product ID cannot be empty")
	}

	stock, err := uc.stockRepo.GetStock(ctx, input.WarehouseID, input.ProductID)
	if err != nil {
		return nil, domain.ErrStockNotFound
	}

	activeReserved, err := uc.stockRepo.GetActiveReservedQty(ctx, stock.ID)
	if err != nil {
		return nil, err
	}

	return &GetStockOutput{
		WarehouseID:    stock.WarehouseID,
		ProductID:      stock.ProductID,
		CurrentStock:   stock.CurrentStock,
		ReservedStock:  activeReserved,
		AvailableStock: stock.AvailableStock(activeReserved),
	}, nil
}
