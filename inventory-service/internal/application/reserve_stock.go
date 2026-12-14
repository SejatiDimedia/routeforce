package application

import (
	"context"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"routeforce/inventory-service/internal/domain"
)

type StockItemInput struct {
	ProductID string  `json:"product_id"`
	Qty       float64 `json:"qty"`
}

type ReserveStockInput struct {
	OrderID     string           `json:"order_id"`
	WarehouseID string           `json:"warehouse_id"`
	Items       []StockItemInput `json:"items"`
	TTLSeconds  int              `json:"ttl_seconds,omitempty"`
}

type ReserveStockOutput struct {
	Success bool   `json:"success"`
	Reason  string `json:"reason,omitempty"`
}

type ReserveStockUseCase struct {
	stockRepo   domain.StockRepository
	lockManager domain.LockManager
}

func NewReserveStockUseCase(stockRepo domain.StockRepository, lockManager domain.LockManager) *ReserveStockUseCase {
	return &ReserveStockUseCase{
		stockRepo:   stockRepo,
		lockManager: lockManager,
	}
}

func (uc *ReserveStockUseCase) Execute(ctx context.Context, input ReserveStockInput) (*ReserveStockOutput, error) {
	if strings.TrimSpace(input.OrderID) == "" {
		return &ReserveStockOutput{Success: false, Reason: "order_id_empty"}, errors.New("order ID cannot be empty")
	}
	if strings.TrimSpace(input.WarehouseID) == "" {
		return &ReserveStockOutput{Success: false, Reason: "warehouse_id_empty"}, errors.New("warehouse ID cannot be empty")
	}
	if len(input.Items) == 0 {
		return &ReserveStockOutput{Success: false, Reason: "items_empty"}, errors.New("items list cannot be empty")
	}

	ttlSeconds := input.TTLSeconds
	if ttlSeconds <= 0 {
		ttlSeconds = 900 // Default 15 minutes TTL
	}

	// Aggregate demand before locking so each stock row is locked and checked once.
	qtyByProduct := make(map[string]float64, len(input.Items))
	productIDs := make([]string, 0, len(input.Items))
	for _, item := range input.Items {
		if strings.TrimSpace(item.ProductID) == "" {
			return &ReserveStockOutput{Success: false, Reason: "product_id_empty"}, errors.New("product ID cannot be empty")
		}
		if item.Qty <= 0 || math.IsNaN(item.Qty) || math.IsInf(item.Qty, 0) {
			return &ReserveStockOutput{Success: false, Reason: "invalid_quantity"}, domain.ErrInvalidReservationQty
		}

		productID := item.ProductID
		if id, err := uuid.Parse(productID); err == nil {
			productID = id.String()
		}
		qty, exists := qtyByProduct[productID]
		if !exists {
			productIDs = append(productIDs, productID)
		}
		qty += item.Qty
		if math.IsInf(qty, 0) {
			return &ReserveStockOutput{Success: false, Reason: "invalid_quantity"}, domain.ErrInvalidReservationQty
		}
		qtyByProduct[productID] = qty
	}
	// Keep lock ordering stable across orders containing different SKUs.
	sort.Strings(productIDs)

	// Acquire distributed locks for each product in the warehouse
	unlocks := make([]func(), 0, len(productIDs))
	defer func() {
		for _, unlock := range unlocks {
			unlock()
		}
	}()

	lockTTL := 10 * time.Second
	for _, productID := range productIDs {
		lockKey := fmt.Sprintf("lock:stock:%s:%s", input.WarehouseID, productID)
		unlock, err := uc.lockManager.AcquireLock(ctx, lockKey, lockTTL)
		if err != nil {
			return &ReserveStockOutput{Success: false, Reason: "lock_failed"}, fmt.Errorf("%w: %v", domain.ErrLockAcquisitionFailed, err)
		}
		unlocks = append(unlocks, unlock)
	}

	// A retry after a lost response can find reservations created by the previous attempt.
	previous, err := uc.stockRepo.FindReservationsByOrderID(ctx, input.OrderID)
	if err != nil {
		return &ReserveStockOutput{Success: false, Reason: "database_error"}, err
	}
	now := time.Now().UTC()
	pending := make(map[string]float64)
	for _, reservation := range previous {
		switch reservation.Status {
		case domain.ReservationStatusConfirmed:
			return &ReserveStockOutput{Success: false, Reason: "reservation_already_confirmed"}, domain.ErrReservationNotActive
		case domain.ReservationStatusReserved:
			if _, exists := pending[reservation.WarehouseStockID]; !reservation.IsActive(now) || exists {
				return &ReserveStockOutput{Success: false, Reason: "previous_reservation_incomplete"}, domain.ErrReservationNotActive
			}
			pending[reservation.WarehouseStockID] = reservation.QtyReserved
		}
	}
	if len(pending) != 0 && len(pending) != len(productIDs) {
		return &ReserveStockOutput{Success: false, Reason: "previous_reservation_incomplete"}, domain.ErrReservationNotActive
	}

	// 1. Verify stock availability for ALL items first
	type stockCheck struct {
		stock *domain.WarehouseStock
		qty   float64
	}
	checks := make([]stockCheck, 0, len(productIDs))

	for _, productID := range productIDs {
		qty := qtyByProduct[productID]
		stock, err := uc.stockRepo.GetStock(ctx, input.WarehouseID, productID)
		if err != nil {
			return &ReserveStockOutput{Success: false, Reason: "stock_not_found"}, domain.ErrStockNotFound
		}
		if len(pending) != 0 {
			if pending[stock.ID] != qty {
				return &ReserveStockOutput{Success: false, Reason: "previous_reservation_incomplete"}, domain.ErrReservationNotActive
			}
			continue
		}

		activeReserved, err := uc.stockRepo.GetActiveReservedQty(ctx, stock.ID)
		if err != nil {
			return &ReserveStockOutput{Success: false, Reason: "database_error"}, err
		}

		if !stock.CanReserve(qty, activeReserved) {
			return &ReserveStockOutput{
				Success: false,
				Reason:  fmt.Sprintf("insufficient_stock for product %s (requested: %.2f, available: %.2f)", productID, qty, stock.AvailableStock(activeReserved)),
			}, domain.ErrInsufficientStock
		}

		checks = append(checks, stockCheck{stock: stock, qty: qty})
	}

	// 2. All items can be reserved -> persist reservations with TTL
	expiresAt := time.Now().UTC().Add(time.Duration(ttlSeconds) * time.Second)

	for _, c := range checks {
		reservation, err := domain.NewStockReservation(
			uuid.New().String(),
			c.stock.ID,
			input.OrderID,
			c.qty,
			expiresAt,
		)
		if err != nil {
			return &ReserveStockOutput{Success: false, Reason: "reservation_creation_failed"}, err
		}

		if err := uc.stockRepo.CreateReservation(ctx, reservation); err != nil {
			return &ReserveStockOutput{Success: false, Reason: "save_reservation_failed"}, err
		}
	}

	return &ReserveStockOutput{
		Success: true,
		Reason:  "",
	}, nil
}
