package domain

import (
	"errors"
	"strings"
	"time"
)

type WarehouseStock struct {
	ID           string
	WarehouseID  string
	ProductID    string
	CurrentStock float64
	CreatedAt    time.Time
	UpdatedAt    time.Time
}

func NewWarehouseStock(id, warehouseID, productID string, currentStock float64) (*WarehouseStock, error) {
	if strings.TrimSpace(id) == "" {
		return nil, errors.New("warehouse stock ID cannot be empty")
	}
	if strings.TrimSpace(warehouseID) == "" {
		return nil, errors.New("warehouse ID cannot be empty")
	}
	if strings.TrimSpace(productID) == "" {
		return nil, errors.New("product ID cannot be empty")
	}
	if currentStock < 0 {
		return nil, errors.New("current stock cannot be negative")
	}

	now := time.Now().UTC()
	return &WarehouseStock{
		ID:           id,
		WarehouseID:  strings.TrimSpace(warehouseID),
		ProductID:    strings.TrimSpace(productID),
		CurrentStock: currentStock,
		CreatedAt:    now,
		UpdatedAt:    now,
	}, nil
}

// AvailableStock calculates current physical stock minus active unexpired reservations.
func (s *WarehouseStock) AvailableStock(activeReservedQty float64) float64 {
	avail := s.CurrentStock - activeReservedQty
	if avail < 0 {
		return 0
	}
	return avail
}

// CanReserve checks whether the stock can satisfy the requested reservation quantity.
func (s *WarehouseStock) CanReserve(requestedQty, activeReservedQty float64) bool {
	if requestedQty <= 0 {
		return false
	}
	return s.AvailableStock(activeReservedQty) >= requestedQty
}

// Deduct deducts physical stock upon order confirmation.
func (s *WarehouseStock) Deduct(qty float64) error {
	if qty <= 0 {
		return errors.New("deduction quantity must be positive")
	}
	if s.CurrentStock < qty {
		return ErrInsufficientStock
	}
	s.CurrentStock -= qty
	s.UpdatedAt = time.Now().UTC()
	return nil
}
