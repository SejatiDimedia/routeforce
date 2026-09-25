package application

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"routeforce/order-service/internal/domain"
)

var (
	ErrInvalidInput = errors.New("invalid input data")
)

type CreateOrderItemInput struct {
	ProductID string `json:"product_id"`
	Qty       int    `json:"qty"`
	Notes     string `json:"notes,omitempty"`
}

type CreateOrderInput struct {
	OrderID         string                 `json:"id,omitempty"`
	StoreID         string                 `json:"store_id"`
	SalesRepID      *string                `json:"sales_rep_id,omitempty"`
	VisitID         *string                `json:"visit_id,omitempty"`
	Channel         string                 `json:"channel"`
	Status          string                 `json:"status,omitempty"` // optional: defaults to confirmed for Phase 0 compatibility
	Items           []CreateOrderItemInput `json:"items"`
	CreatedAtClient time.Time              `json:"created_at_client,omitempty"`
}

type CreateOrderOutput struct {
	OrderID     string  `json:"order_id"`
	Status      string  `json:"status"`
	TotalAmount float64 `json:"total_amount"`
}

type CreateOrderUseCase struct {
	orderRepo     domain.OrderRepository
	priceProvider domain.ProductPriceProvider
}

func NewCreateOrderUseCase(
	orderRepo domain.OrderRepository,
	priceProvider domain.ProductPriceProvider,
) *CreateOrderUseCase {
	return &CreateOrderUseCase{
		orderRepo:     orderRepo,
		priceProvider: priceProvider,
	}
}

func (uc *CreateOrderUseCase) Execute(ctx context.Context, input CreateOrderInput) (*CreateOrderOutput, error) {
	if len(input.Items) == 0 {
		return nil, domain.ErrEmptyItems
	}

	channel := domain.Channel(strings.TrimSpace(input.Channel))
	if !channel.IsValid() {
		return nil, domain.ErrInvalidChannel
	}

	order, err := domain.NewOrder(
		input.OrderID,
		input.StoreID,
		input.SalesRepID,
		input.VisitID,
		channel,
		input.CreatedAtClient,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to initialize order domain model: %w", err)
	}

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

	if err := order.Validate(); err != nil {
		return nil, fmt.Errorf("order validation failed: %w", err)
	}

	if input.Status != "" {
		order.Status = domain.OrderStatus(input.Status)
	} else {
		// In Phase 0 (without reservation lock), orders default to confirmed
		order.Confirm()
	}

	if err := uc.orderRepo.Save(ctx, order); err != nil {
		return nil, fmt.Errorf("failed to persist order: %w", err)
	}

	return &CreateOrderOutput{
		OrderID:     order.ID,
		Status:      string(order.Status),
		TotalAmount: order.TotalAmount,
	}, nil
}
