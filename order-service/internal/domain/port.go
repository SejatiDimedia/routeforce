package domain

import (
	"context"
)

// OrderRepository defines the outbound port for persisting and retrieving orders.
type OrderRepository interface {
	Save(ctx context.Context, order *Order) error
	FindByID(ctx context.Context, id string) (*Order, error)
}

// ProductPriceProvider defines the outbound port to retrieve the current base price of a product.
type ProductPriceProvider interface {
	GetPrice(ctx context.Context, productID string) (float64, error)
}
