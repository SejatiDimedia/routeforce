package domain

import (
	"errors"
	"fmt"
	"strings"
)

var (
	ErrEmptyProductSKU   = errors.New("product SKU cannot be empty")
	ErrEmptyProductName  = errors.New("product name cannot be empty")
	ErrInvalidBasePrice  = errors.New("product base price cannot be negative")
	ErrProductNotFound   = errors.New("product not found")
	ErrInactiveProduct   = errors.New("product is inactive and cannot be ordered")
)

// Product represents an item in the master product catalog.
type Product struct {
	ID        string  `json:"id"`
	SKU       string  `json:"sku"`
	Name      string  `json:"name"`
	BasePrice float64 `json:"base_price"`
	Category  string  `json:"category"`
	IsActive  bool    `json:"is_active"`
}

// NewProduct creates a new Product entity with domain invariant validation.
func NewProduct(id, sku, name, category string, basePrice float64) (*Product, error) {
	if strings.TrimSpace(sku) == "" {
		return nil, ErrEmptyProductSKU
	}
	if strings.TrimSpace(name) == "" {
		return nil, ErrEmptyProductName
	}
	if basePrice < 0 {
		return nil, ErrInvalidBasePrice
	}

	prodID := strings.TrimSpace(id)
	if prodID == "" {
		generatedUUID, err := GenerateUUIDv4()
		if err != nil {
			return nil, fmt.Errorf("failed to generate product UUID: %w", err)
		}
		prodID = generatedUUID
	}

	return &Product{
		ID:        prodID,
		SKU:       strings.TrimSpace(sku),
		Name:      strings.TrimSpace(name),
		BasePrice: basePrice,
		Category:  strings.TrimSpace(category),
		IsActive:  true,
	}, nil
}

// Update updates product information including SKU, Name, Category, BasePrice, and IsActive status.
func (p *Product) Update(sku, name, category string, basePrice float64, isActive bool) error {
	trimmedSKU := strings.TrimSpace(sku)
	trimmedName := strings.TrimSpace(name)
	if trimmedSKU == "" {
		return ErrEmptyProductSKU
	}
	if trimmedName == "" {
		return ErrEmptyProductName
	}
	if basePrice < 0 {
		return ErrInvalidBasePrice
	}

	p.SKU = trimmedSKU
	p.Name = trimmedName
	p.Category = strings.TrimSpace(category)
	p.BasePrice = basePrice
	p.IsActive = isActive
	return nil
}

