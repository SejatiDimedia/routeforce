package application

import (
	"context"
	"fmt"

	"routeforce/order-service/internal/domain"
)

type CancelOrderInput struct {
	OrderID             string
	SalesRepID          string
	IsSupervisorOrOwner bool
}

type CancelOrderUseCase struct {
	orderRepo domain.OrderRepository
}

func NewCancelOrderUseCase(orderRepo domain.OrderRepository) *CancelOrderUseCase {
	return &CancelOrderUseCase{orderRepo: orderRepo}
}

func (uc *CancelOrderUseCase) Execute(ctx context.Context, input CancelOrderInput) error {
	order, err := uc.orderRepo.FindByID(ctx, input.OrderID)
	if err != nil {
		return domain.ErrOrderNotFound
	}

	// Authorization check: non-supervisors can only cancel their own orders
	if !input.IsSupervisorOrOwner && input.SalesRepID != "" && order.SalesRepID != nil && *order.SalesRepID != input.SalesRepID {
		return domain.ErrUnauthorizedOrderAccess
	}

	// Invariant state check
	if err := order.Cancel(); err != nil {
		return err
	}

	if err := uc.orderRepo.Update(ctx, order); err != nil {
		return fmt.Errorf("failed to persist cancelled order: %w", err)
	}

	return nil
}
