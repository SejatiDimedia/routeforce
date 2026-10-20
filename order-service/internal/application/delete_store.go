package application

import (
	"context"
	"errors"
	"strings"

	"routeforce/order-service/internal/domain"
)

type DeleteStoreInput struct {
	StoreID string
}

type DeleteStoreOutput struct {
	StoreID string `json:"store_id"`
	Action  string `json:"action"` // "deleted" or "archived"
	Message string `json:"message"`
}

type DeleteStoreUseCase struct {
	storeRepo domain.StoreRepository
}

func NewDeleteStoreUseCase(storeRepo domain.StoreRepository) *DeleteStoreUseCase {
	return &DeleteStoreUseCase{
		storeRepo: storeRepo,
	}
}

func (uc *DeleteStoreUseCase) Execute(ctx context.Context, input DeleteStoreInput) (*DeleteStoreOutput, error) {
	storeID := strings.TrimSpace(input.StoreID)
	if storeID == "" {
		return nil, errors.New("store ID cannot be empty")
	}

	action, err := uc.storeRepo.Delete(ctx, storeID)
	if err != nil {
		return nil, err
	}

	var msg string
	if action == "deleted" {
		msg = "Outlet permanently deleted from system."
	} else {
		msg = "Outlet has historical visits or orders. It has been safely archived/deactivated."
	}

	return &DeleteStoreOutput{
		StoreID: storeID,
		Action:  action,
		Message: msg,
	}, nil
}
