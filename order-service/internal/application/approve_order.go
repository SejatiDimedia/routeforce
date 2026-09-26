package application

import (
	"context"
	"fmt"

	"routeforce/order-service/internal/domain"
)

type ApproveOrderInput struct {
	OrderID    string
	ApproverID string
}

type ApproveOrderUseCase struct {
	orderRepo   domain.OrderRepository
	productRepo domain.ProductRepository
}

func NewApproveOrderUseCase(orderRepo domain.OrderRepository) *ApproveOrderUseCase {
	return &ApproveOrderUseCase{orderRepo: orderRepo}
}

func (uc *ApproveOrderUseCase) WithProductRepo(productRepo domain.ProductRepository) *ApproveOrderUseCase {
	uc.productRepo = productRepo
	return uc
}

func (uc *ApproveOrderUseCase) Execute(ctx context.Context, input ApproveOrderInput) (*OrderDetailOutput, error) {
	order, err := uc.orderRepo.FindByID(ctx, input.OrderID)
	if err != nil {
		return nil, domain.ErrOrderNotFound
	}

	// Invariant check: only pending orders can be approved
	if !order.CanBeModified() {
		return nil, domain.ErrOrderCannotBeModified
	}

	order.Confirm()

	if err := uc.orderRepo.Update(ctx, order); err != nil {
		return nil, fmt.Errorf("failed to persist approved order: %w", err)
	}

	items := make([]OrderItemDetail, 0, len(order.Items))
	for _, item := range order.Items {
		itemDetail := OrderItemDetail{
			ID:           item.ID,
			ProductID:    item.ProductID,
			Qty:          item.Qty,
			PriceAtOrder: item.PriceAtOrder,
			Subtotal:     float64(item.Qty) * item.PriceAtOrder,
			Notes:        item.Notes,
		}

		if uc.productRepo != nil {
			if prod, err := uc.productRepo.FindByID(ctx, item.ProductID); err == nil && prod != nil {
				itemDetail.ProductName = prod.Name
				itemDetail.ProductSKU = prod.SKU
			}
		}

		items = append(items, itemDetail)
	}

	return &OrderDetailOutput{
		ID:              order.ID,
		StoreID:         order.StoreID,
		SalesRepID:      order.SalesRepID,
		VisitID:         order.VisitID,
		Channel:         string(order.Channel),
		Status:          string(order.Status),
		PaymentStatus:   string(order.PaymentStatus),
		TotalAmount:     order.TotalAmount,
		CreatedAtClient: order.CreatedAtClient,
		SyncedAt:        order.SyncedAt,
		CreatedAt:       order.CreatedAt,
		Items:           items,
	}, nil
}
