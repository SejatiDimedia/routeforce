package application

import (
	"context"
	"fmt"

	"routeforce/order-service/internal/domain"
)

type UpdateOrderInput struct {
	OrderID    string
	SalesRepID string
	Items      []CreateOrderItemInput
}

type UpdateOrderUseCase struct {
	orderRepo     domain.OrderRepository
	priceProvider domain.ProductPriceProvider
	productRepo   domain.ProductRepository
}

func NewUpdateOrderUseCase(
	orderRepo domain.OrderRepository,
	priceProvider domain.ProductPriceProvider,
	productRepo domain.ProductRepository,
) *UpdateOrderUseCase {
	return &UpdateOrderUseCase{
		orderRepo:     orderRepo,
		priceProvider: priceProvider,
		productRepo:   productRepo,
	}
}

func (uc *UpdateOrderUseCase) Execute(ctx context.Context, input UpdateOrderInput) (*OrderDetailOutput, error) {
	// 1. Retrieve the existing order
	order, err := uc.orderRepo.FindByID(ctx, input.OrderID)
	if err != nil {
		return nil, domain.ErrOrderNotFound
	}

	// 2. Check authorization: only the creator rep can modify
	if input.SalesRepID != "" && order.SalesRepID != nil && *order.SalesRepID != input.SalesRepID {
		return nil, domain.ErrUnauthorizedOrderAccess
	}

	// 3. Invariant check: only 'pending' orders can be modified
	if !order.CanBeModified() {
		return nil, domain.ErrOrderCannotBeModified
	}

	if len(input.Items) == 0 {
		return nil, domain.ErrEmptyItems
	}

	// 4. Clear existing items and repopulate with updated items & price snapshots
	order.ClearItems()
	for _, item := range input.Items {
		var price float64
		if uc.priceProvider != nil {
			p, err := uc.priceProvider.GetPrice(ctx, item.ProductID)
			if err != nil {
				return nil, fmt.Errorf("failed to retrieve price for product %s: %w", item.ProductID, err)
			}
			price = p
		}

		if err := order.AddItem("", item.ProductID, item.Qty, price, item.Notes); err != nil {
			return nil, fmt.Errorf("failed to add item to order: %w", err)
		}
	}

	// 5. Invariant validation
	if err := order.Validate(); err != nil {
		return nil, fmt.Errorf("order validation failed: %w", err)
	}

	// 6. Persist changes
	if err := uc.orderRepo.Update(ctx, order); err != nil {
		return nil, fmt.Errorf("failed to update order: %w", err)
	}

	// 7. Format output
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
