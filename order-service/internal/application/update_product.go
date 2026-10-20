package application

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"routeforce/order-service/internal/domain"
)

type UpdateProductInput struct {
	ProductID string   `json:"product_id"`
	SKU       *string  `json:"sku,omitempty"`
	Name      *string  `json:"name,omitempty"`
	Category  *string  `json:"category,omitempty"`
	BasePrice *float64 `json:"base_price,omitempty"`
	IsActive  *bool    `json:"is_active,omitempty"`
}

type UpdateProductUseCase struct {
	productRepo domain.ProductRepository
}

func NewUpdateProductUseCase(productRepo domain.ProductRepository) *UpdateProductUseCase {
	return &UpdateProductUseCase{productRepo: productRepo}
}

func (uc *UpdateProductUseCase) Execute(ctx context.Context, input UpdateProductInput) (*domain.Product, error) {
	productID := strings.TrimSpace(input.ProductID)
	if productID == "" {
		return nil, domain.ErrProductNotFound
	}

	product, err := uc.productRepo.FindByID(ctx, productID)
	if err != nil {
		return nil, fmt.Errorf("failed to find product: %w", err)
	}

	sku := product.SKU
	if input.SKU != nil && strings.TrimSpace(*input.SKU) != "" {
		newSKU := strings.TrimSpace(*input.SKU)
		if newSKU != product.SKU {
			// Check if new SKU is taken
			existing, err := uc.productRepo.FindBySKU(ctx, newSKU)
			if err == nil && existing != nil && existing.ID != product.ID {
				return nil, errors.New("product SKU already in use by another item")
			}
			sku = newSKU
		}
	}

	name := product.Name
	if input.Name != nil {
		name = *input.Name
	}

	category := product.Category
	if input.Category != nil {
		category = *input.Category
	}

	price := product.BasePrice
	if input.BasePrice != nil {
		price = *input.BasePrice
	}

	isActive := product.IsActive
	if input.IsActive != nil {
		isActive = *input.IsActive
	}

	if err := product.Update(sku, name, category, price, isActive); err != nil {
		return nil, err
	}

	if err := uc.productRepo.Save(ctx, product); err != nil {
		return nil, fmt.Errorf("failed to update product: %w", err)
	}

	return product, nil
}
