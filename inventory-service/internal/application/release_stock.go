package application

import (
	"context"
	"errors"
	"strings"

	"routeforce/inventory-service/internal/domain"
)

type ReleaseStockInput struct {
	OrderID string `json:"order_id"`
	Reason  string `json:"reason,omitempty"`
}

type ReleaseStockOutput struct {
	Success bool   `json:"success"`
	Reason  string `json:"reason,omitempty"`
}

type ReleaseStockUseCase struct {
	stockRepo domain.StockRepository
}

func NewReleaseStockUseCase(stockRepo domain.StockRepository) *ReleaseStockUseCase {
	return &ReleaseStockUseCase{
		stockRepo: stockRepo,
	}
}

func (uc *ReleaseStockUseCase) Execute(ctx context.Context, input ReleaseStockInput) (*ReleaseStockOutput, error) {
	if strings.TrimSpace(input.OrderID) == "" {
		return &ReleaseStockOutput{Success: false, Reason: "order_id_empty"}, errors.New("order ID cannot be empty")
	}

	if err := uc.stockRepo.ReleaseReservationsByOrderID(ctx, strings.TrimSpace(input.OrderID)); err != nil {
		return &ReleaseStockOutput{Success: false, Reason: "database_error"}, err
	}

	return &ReleaseStockOutput{
		Success: true,
		Reason:  "",
	}, nil
}
