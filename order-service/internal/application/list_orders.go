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

type OrderItemSummary struct {
	ID           string  `json:"id"`
	ProductID    string  `json:"product_id"`
	ProductName  string  `json:"product_name,omitempty"`
	ProductSKU   string  `json:"product_sku,omitempty"`
	Qty          int     `json:"qty"`
	PriceAtOrder float64 `json:"price_at_order"`
	Subtotal     float64 `json:"subtotal"`
	Notes        string  `json:"notes,omitempty"`
}

type OrderSummaryOutput struct {
	ID              string             `json:"id"`
	StoreID         string             `json:"store_id"`
	SalesRepID      *string            `json:"sales_rep_id,omitempty"`
	VisitID         *string            `json:"visit_id,omitempty"`
	Channel         string             `json:"channel"`
	Status          string             `json:"status"`
	PaymentStatus   string             `json:"payment_status"`
	TotalAmount     float64            `json:"total_amount"`
	ItemCount       int                `json:"item_count"`
	CreatedAtClient time.Time          `json:"created_at_client"`
	SyncedAt        *time.Time         `json:"synced_at,omitempty"`
	CreatedAt       time.Time          `json:"created_at"`
	Items           []OrderItemSummary `json:"items"`
}

type ListOrdersUseCase struct {
	orderRepo   domain.OrderRepository
	productRepo domain.ProductRepository
}

func NewListOrdersUseCase(orderRepo domain.OrderRepository) *ListOrdersUseCase {
	return &ListOrdersUseCase{orderRepo: orderRepo}
}

func (uc *ListOrdersUseCase) WithProductRepo(productRepo domain.ProductRepository) *ListOrdersUseCase {
	uc.productRepo = productRepo
	return uc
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

	// Cache product names/SKUs if productRepo is configured
	var productMap map[string]*domain.Product
	if uc.productRepo != nil {
		if prods, err := uc.productRepo.FindAllActive(ctx); err == nil {
			productMap = make(map[string]*domain.Product, len(prods))
			for _, p := range prods {
				productMap[p.ID] = p
			}
		}
	}

	result := make([]OrderSummaryOutput, 0, len(orders))
	for _, o := range orders {
		items := make([]OrderItemSummary, 0, len(o.Items))
		for _, item := range o.Items {
			it := OrderItemSummary{
				ID:           item.ID,
				ProductID:    item.ProductID,
				Qty:          item.Qty,
				PriceAtOrder: item.PriceAtOrder,
				Subtotal:     float64(item.Qty) * item.PriceAtOrder,
				Notes:        item.Notes,
			}
			if productMap != nil {
				if prod, ok := productMap[item.ProductID]; ok {
					it.ProductName = prod.Name
					it.ProductSKU = prod.SKU
				}
			}
			items = append(items, it)
		}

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
			Items:           items,
		})
	}

	return result, nil
}
