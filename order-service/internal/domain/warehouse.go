package domain

import (
	"errors"
	"time"
)

var (
	ErrStockNotFound     = errors.New("stock record not found")
	ErrInvalidStockDelta = errors.New("resulting stock cannot be negative")
)

type Warehouse struct {
	ID            string    `json:"id"`
	Name          string    `json:"name"`
	TerritoryID   string    `json:"territory_id"`
	TerritoryName string    `json:"territory_name,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
}

type WarehouseStockItem struct {
	ID             string    `json:"id"`
	WarehouseID    string    `json:"warehouse_id"`
	ProductID      string    `json:"product_id"`
	SKU            string    `json:"sku"`
	ProductName    string    `json:"product_name"`
	Category       string    `json:"category"`
	BasePrice      float64   `json:"base_price"`
	CurrentStock   float64   `json:"current_stock"`
	ReservedStock  float64   `json:"reserved_stock"`
	AvailableStock float64   `json:"available_stock"`
	UpdatedAt      time.Time `json:"updated_at"`
}
