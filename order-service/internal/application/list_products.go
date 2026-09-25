package application

import (
	"context"

	"routeforce/order-service/internal/domain"
)

type ProductOutput struct {
	ID        string  `json:"id"`
	SKU       string  `json:"sku"`
	Name      string  `json:"name"`
	BasePrice float64 `json:"base_price"`
	Category  string  `json:"category"`
	IsActive  bool    `json:"is_active"`
}

type ListProductsUseCase struct {
	productRepo domain.ProductRepository
}

func NewListProductsUseCase(productRepo domain.ProductRepository) *ListProductsUseCase {
	return &ListProductsUseCase{productRepo: productRepo}
}

func (uc *ListProductsUseCase) Execute(ctx context.Context) ([]ProductOutput, error) {
	products, err := uc.productRepo.FindAllActive(ctx)
	if err != nil {
		return nil, err
	}

	result := make([]ProductOutput, 0, len(products))
	for _, p := range products {
		result = append(result, ProductOutput{
			ID:        p.ID,
			SKU:       p.SKU,
			Name:      p.Name,
			BasePrice: p.BasePrice,
			Category:  p.Category,
			IsActive:  p.IsActive,
		})
	}

	return result, nil
}
