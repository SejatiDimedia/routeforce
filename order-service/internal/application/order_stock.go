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

func (e *stockReservationError) Error() string { return e.cause.Error() }
func (e *stockReservationError) Unwrap() error { return e.cause }

func saveNewOrderWithStock(ctx context.Context, repo domain.OrderRepository, inventory domain.InventoryServiceClient, warehouseID string, order *domain.Order, event *domain.OutboxEvent) error {
	if inventory == nil {
		return repo.CreateWithOutbox(ctx, order, event, nil, nil)
	}
	if warehouseID == "" {
		return &stockReservationError{reason: "warehouse_unavailable", cause: errors.New("warehouse unavailable for inventory reservation")}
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
			return &stockReservationError{reason: reason, cause: fmt.Errorf("failed to call inventory service: %w", err)}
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
