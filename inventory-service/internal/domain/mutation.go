package domain

import (
	"errors"
	"strings"
	"time"
)

type MutationType string

const (
	MutationTypeIn         MutationType = "in"
	MutationTypeOut        MutationType = "out"
	MutationTypeAdjustment MutationType = "adjustment"
)

func (t MutationType) IsValid() bool {
	switch t {
	case MutationTypeIn, MutationTypeOut, MutationTypeAdjustment:
		return true
	default:
		return false
	}
}

type StockMutation struct {
	ID               string       `json:"id"`
	WarehouseStockID string       `json:"warehouse_stock_id"`
	Type             MutationType `json:"type"`
	Qty              float64      `json:"qty"`
	ReferenceOrderID *string      `json:"reference_order_id"`
	CreatedAt        time.Time    `json:"created_at"`
}

func NewStockMutation(id, warehouseStockID string, mutType MutationType, qty float64, refOrderID *string) (*StockMutation, error) {
	if strings.TrimSpace(id) == "" {
		return nil, errors.New("mutation ID cannot be empty")
	}
	if strings.TrimSpace(warehouseStockID) == "" {
		return nil, errors.New("warehouse stock ID cannot be empty")
	}
	if !mutType.IsValid() {
		return nil, ErrInvalidMutationType
	}
	if qty <= 0 {
		return nil, ErrInvalidMutationQty
	}

	return &StockMutation{
		ID:               id,
		WarehouseStockID: strings.TrimSpace(warehouseStockID),
		Type:             mutType,
		Qty:              qty,
		ReferenceOrderID: refOrderID,
		CreatedAt:        time.Now().UTC(),
	}, nil
}
