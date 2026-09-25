package application

import (
	"context"
	"errors"
	"strings"
	"time"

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

	reservations, err := uc.stockRepo.FindReservationsByOrderID(ctx, input.OrderID)
	if err != nil {
		return &ReleaseStockOutput{Success: false, Reason: "database_error"}, err
	}
	if len(reservations) == 0 {
		// Idempotent: already released or no reservations
		return &ReleaseStockOutput{Success: true, Reason: ""}, nil
	}

	now := time.Now().UTC()
	for _, res := range reservations {
		if res.Status == domain.ReservationStatusReserved {
			if err := res.Release(now); err == nil {
				_ = uc.stockRepo.UpdateReservationStatus(ctx, res.ID, domain.ReservationStatusReleased)
			}
		}
	}

	return &ReleaseStockOutput{
		Success: true,
		Reason:  "",
	}, nil
}
