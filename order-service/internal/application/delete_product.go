package application

import (
	"context"
	"errors"
	"strings"

	"routeforce/order-service/internal/domain"
)

type DeleteProductInput struct {
	ProductID string
}

type DeleteProductOutput struct {
	ProductID string `json:"product_id"`
	Action    string `json:"action"` // "deleted" or "archived"
	Message   string `json:"message"`
}

type DeleteProductUseCase struct {
	productRepo domain.ProductRepository
}

func NewDeleteProductUseCase(productRepo domain.ProductRepository) *DeleteProductUseCase {
	return &DeleteProductUseCase{
		productRepo: productRepo,
	}
}

func (uc *DeleteProductUseCase) Execute(ctx context.Context, input DeleteProductInput) (*DeleteProductOutput, error) {
	productID := strings.TrimSpace(input.ProductID)
	if productID == "" {
		return nil, errors.New("product ID cannot be empty")
	}

	action, err := uc.productRepo.Delete(ctx, productID)
	if err != nil {
		return nil, err
	}

	var msg string
	if action == "deleted" {
		msg = "Product permanently deleted from catalog."
	} else {
		msg = "Product has historical transactions or stock movements. It has been safely archived/deactivated."
	}

	return &DeleteProductOutput{
		ProductID: productID,
		Action:    action,
		Message:   msg,
	}, nil
}
