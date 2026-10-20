package application

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"routeforce/order-service/internal/domain"
)

type CreateProductInput struct {
	SKU       string  `json:"sku"`
	Name      string  `json:"name"`
	Category  string  `json:"category"`
	BasePrice float64 `json:"base_price"`
}

type CreateProductUseCase struct {
	productRepo   domain.ProductRepository
	warehouseRepo domain.WarehouseRepository
}

func NewCreateProductUseCase(
	productRepo domain.ProductRepository,
	warehouseRepo domain.WarehouseRepository,
) *CreateProductUseCase {
	return &CreateProductUseCase{
		productRepo:   productRepo,
		warehouseRepo: warehouseRepo,
	}
}

func (uc *CreateProductUseCase) Execute(ctx context.Context, input CreateProductInput) (*domain.Product, error) {
	sku := strings.TrimSpace(input.SKU)
	if sku == "" {
		return nil, domain.ErrEmptyProductSKU
	}

	// Check if SKU already exists
	existing, err := uc.productRepo.FindBySKU(ctx, sku)
	if err == nil && existing != nil {
		return nil, errors.New("product with this SKU already exists")
	}

	product, err := domain.NewProduct("", sku, input.Name, input.Category, input.BasePrice)
	if err != nil {
		return nil, err
	}

	if err := uc.productRepo.Save(ctx, product); err != nil {
		return nil, fmt.Errorf("failed to save product: %w", err)
	}

	// Automatically ensure stock entries exist across all warehouses
	if uc.warehouseRepo != nil {
		_ = uc.warehouseRepo.EnsureProductStockEntries(ctx, product.ID)
	}

	return product, nil
}
