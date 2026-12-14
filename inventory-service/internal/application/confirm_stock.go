package application

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"routeforce/inventory-service/internal/domain"
)

type ConfirmStockInput struct {
	OrderID string `json:"order_id"`
}

type ConfirmStockOutput struct {
	Success bool   `json:"success"`
	Reason  string `json:"reason,omitempty"`
}

type ConfirmStockUseCase struct {
	stockRepo   domain.StockRepository
	lockManager domain.LockManager
}

func NewConfirmStockUseCase(stockRepo domain.StockRepository, lockManager domain.LockManager) *ConfirmStockUseCase {
	return &ConfirmStockUseCase{
		stockRepo:   stockRepo,
		lockManager: lockManager,
	}
}

func (uc *ConfirmStockUseCase) Execute(ctx context.Context, input ConfirmStockInput) (*ConfirmStockOutput, error) {
	if strings.TrimSpace(input.OrderID) == "" {
		return &ConfirmStockOutput{Success: false, Reason: "order_id_empty"}, errors.New("order ID cannot be empty")
	}

	reservations, err := uc.stockRepo.FindReservationsByOrderID(ctx, input.OrderID)
	if err != nil {
		return &ConfirmStockOutput{Success: false, Reason: "database_error"}, err
	}
	if len(reservations) == 0 {
		return &ConfirmStockOutput{Success: false, Reason: "reservation_not_found"}, domain.ErrReservationNotFound
	}

	now := time.Now().UTC()

	// Ignore released attempts and allow replays after a partial or full confirmation.
	pending := make([]*domain.StockReservation, 0, len(reservations))
	alreadyConfirmed := false
	for _, res := range reservations {
		if res.Status == domain.ReservationStatusReleased {
			continue
		}
		if res.Status == domain.ReservationStatusConfirmed {
			alreadyConfirmed = true
			continue
		}
		if res.IsExpired(now) {
			_ = uc.stockRepo.UpdateReservationStatus(ctx, res.ID, domain.ReservationStatusExpired)
			return &ConfirmStockOutput{Success: false, Reason: "reservation_expired"}, domain.ErrReservationExpired
		}
		if res.Status != domain.ReservationStatusReserved {
			return &ConfirmStockOutput{Success: false, Reason: "reservation_not_active"}, domain.ErrReservationNotActive
		}
		pending = append(pending, res)
	}
	if len(pending) == 0 && !alreadyConfirmed {
		return &ConfirmStockOutput{Success: false, Reason: "reservation_not_active"}, domain.ErrReservationNotActive
	}

	for _, res := range pending {
		lockKey := fmt.Sprintf("lock:stock_id:%s", res.WarehouseStockID)
		unlock, err := uc.lockManager.AcquireLock(ctx, lockKey, 10*time.Second)
		if err != nil {
			return &ConfirmStockOutput{Success: false, Reason: "lock_failed"}, fmt.Errorf("%w: %v", domain.ErrLockAcquisitionFailed, err)
		}

		err = func() error {
			defer unlock()

			if err := res.Confirm(now); err != nil {
				return err
			}

			mutation, err := domain.NewStockMutation(
				uuid.New().String(),
				res.WarehouseStockID,
				domain.MutationTypeOut,
				res.QtyReserved,
				&input.OrderID,
			)
			if err != nil {
				return err
			}

			return uc.stockRepo.ConfirmReservationAndDeductStock(ctx, res, mutation)
		}()

		if err != nil {
			return &ConfirmStockOutput{Success: false, Reason: err.Error()}, err
		}
	}

	return &ConfirmStockOutput{
		Success: true,
		Reason:  "",
	}, nil
}
