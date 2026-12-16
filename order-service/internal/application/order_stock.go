package application

import (
	"context"
	"errors"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"
)

type stockReservationError struct {
	reason string
	cause  error
}

var ErrInventoryUnavailable = errors.New("inventory reservation is unavailable")

func (e *stockReservationError) Error() string { return e.cause.Error() }
func (e *stockReservationError) Unwrap() error { return e.cause }

func saveNewOrderWithStock(ctx context.Context, repo domain.OrderRepository, inventory domain.InventoryServiceClient, warehouseID string, order *domain.Order, event *domain.OutboxEvent) error {
	if inventory == nil {
		return &stockReservationError{reason: "inventory_unavailable", cause: ErrInventoryUnavailable}
	}
	if warehouseID == "" {
		return &stockReservationError{reason: "warehouse_unavailable", cause: fmt.Errorf("%w: warehouse unavailable", ErrInventoryUnavailable)}
	}

	items := make([]domain.InventoryStockItem, len(order.Items))
	for i, item := range order.Items {
		items[i] = domain.InventoryStockItem{ProductID: item.ProductID, Qty: float64(item.Qty)}
	}

	reserve := func(ctx context.Context) error {
		ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
		defer cancel()
		success, reason, err := inventory.ReserveStock(ctx, order.ID, warehouseID, items, 900)
		if err != nil {
			return &stockReservationError{reason: "inventory_unavailable", cause: fmt.Errorf("%w: %v", ErrInventoryUnavailable, err)}
		}
		if !success {
			return &stockReservationError{reason: reason, cause: fmt.Errorf("%w: %s", domain.ErrInsufficientStock, reason)}
		}
		return nil
	}
	release := func(ctx context.Context) error {
		success, err := inventory.ReleaseStock(ctx, order.ID, "order_creation_failed")
		if err != nil {
			return err
		}
		if !success {
			return errors.New("inventory did not release the reservation")
		}
		return nil
	}

	return repo.CreateWithOutbox(ctx, order, event, reserve, release)
}
