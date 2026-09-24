package application

import (
	"context"
	"time"

	"routeforce/order-service/internal/domain"
)

type ListOrdersFilter struct {
	StoreID    *string
	SalesRepID *string
	Status     *string
	Limit      int
	Offset     int
}

type OrderSummaryOutput struct {
	ID              string     `json:"id"`
	StoreID         string     `json:"store_id"`
	SalesRepID      *string    `json:"sales_rep_id,omitempty"`
	VisitID         *string    `json:"visit_id,omitempty"`
	Channel         string     `json:"channel"`
	Status          string     `json:"status"`
	PaymentStatus   string     `json:"payment_status"`
	TotalAmount     float64    `json:"total_amount"`
	ItemCount       int        `json:"item_count"`
	CreatedAtClient time.Time  `json:"created_at_client"`
	SyncedAt        *time.Time `json:"synced_at,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
}

type ListOrdersUseCase struct {
	orderRepo domain.OrderRepository
}

func NewListOrdersUseCase(orderRepo domain.OrderRepository) *ListOrdersUseCase {
	return &ListOrdersUseCase{orderRepo: orderRepo}
}

func (uc *ListOrdersUseCase) Execute(ctx context.Context, filter ListOrdersFilter) ([]OrderSummaryOutput, error) {
	domainFilter := domain.OrderFilter{
		StoreID:    filter.StoreID,
		SalesRepID: filter.SalesRepID,
		Limit:      filter.Limit,
		Offset:     filter.Offset,
	}

	if filter.Status != nil && *filter.Status != "" {
		st := domain.OrderStatus(*filter.Status)
		domainFilter.Status = &st
	}

	orders, err := uc.orderRepo.FindAll(ctx, domainFilter)
	if err != nil {
		return nil, err
	}

	result := make([]OrderSummaryOutput, 0, len(orders))
	for _, o := range orders {
		result = append(result, OrderSummaryOutput{
			ID:              o.ID,
			StoreID:         o.StoreID,
			SalesRepID:      o.SalesRepID,
			VisitID:         o.VisitID,
			Channel:         string(o.Channel),
			Status:          string(o.Status),
			PaymentStatus:   string(o.PaymentStatus),
			TotalAmount:     o.TotalAmount,
			ItemCount:       len(o.Items),
			CreatedAtClient: o.CreatedAtClient,
			SyncedAt:        o.SyncedAt,
			CreatedAt:       o.CreatedAt,
		})
	}

	return result, nil
}
