package application

import (
	"context"
	"errors"
	"fmt"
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

	// Sort product IDs to prevent deadlocks when locking multiple resources
	sortedItems := make([]StockItemInput, len(input.Items))
	copy(sortedItems, input.Items)
	sort.Slice(sortedItems, func(i, j int) bool {
		return sortedItems[i].ProductID < sortedItems[j].ProductID
	})

	// Acquire distributed locks for each product in the warehouse
	unlocks := make([]func(), 0, len(sortedItems))
	defer func() {
		for _, unlock := range unlocks {
			unlock()
		}
	}()

	lockTTL := 10 * time.Second
	for _, item := range sortedItems {
		if strings.TrimSpace(item.ProductID) == "" {
			return &ReserveStockOutput{Success: false, Reason: "product_id_empty"}, errors.New("product ID cannot be empty")
		}
		if item.Qty <= 0 {
			return &ReserveStockOutput{Success: false, Reason: "invalid_quantity"}, domain.ErrInvalidReservationQty
		}

		lockKey := fmt.Sprintf("lock:stock:%s:%s", input.WarehouseID, item.ProductID)
		unlock, err := uc.lockManager.AcquireLock(ctx, lockKey, lockTTL)
		if err != nil {
			return &ReserveStockOutput{Success: false, Reason: "lock_failed"}, fmt.Errorf("%w: %v", domain.ErrLockAcquisitionFailed, err)
		}
		unlocks = append(unlocks, unlock)
	}

	// 1. Verify stock availability for ALL items first
	type stockCheck struct {
		stock *domain.WarehouseStock
		qty   float64
	}
	checks := make([]stockCheck, 0, len(sortedItems))

	for _, item := range sortedItems {
		stock, err := uc.stockRepo.GetStock(ctx, input.WarehouseID, item.ProductID)
		if err != nil {
			return &ReserveStockOutput{Success: false, Reason: "stock_not_found"}, domain.ErrStockNotFound
		}

		activeReserved, err := uc.stockRepo.GetActiveReservedQty(ctx, stock.ID)
		if err != nil {
			return &ReserveStockOutput{Success: false, Reason: "database_error"}, err
		}

		if !stock.CanReserve(item.Qty, activeReserved) {
			return &ReserveStockOutput{
				Success: false,
				Reason:  fmt.Sprintf("insufficient_stock for product %s (requested: %.2f, available: %.2f)", item.ProductID, item.Qty, stock.AvailableStock(activeReserved)),
			}, domain.ErrInsufficientStock
		}

		checks = append(checks, stockCheck{stock: stock, qty: item.Qty})
	}

	// 2. All items can be reserved -> persist reservations with TTL
	now := time.Now().UTC()
	expiresAt := now.Add(time.Duration(ttlSeconds) * time.Second)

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
