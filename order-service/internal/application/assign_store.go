package application

import (
	"context"
	"fmt"
	"strings"

	"routeforce/order-service/internal/domain"
)

type AssignStoreInput struct {
	StoreID    string
	SalesRepID string
}

type AssignStoreOutput struct {
	StoreID            string
	StoreName          string
	AssignedSalesRepID string
	SalesRepName       string
	TerritoryID        string
}

type AssignStoreUseCase struct {
	storeRepo domain.StoreRepository
	staffRepo domain.StaffRepository
}

func NewAssignStoreUseCase(
	storeRepo domain.StoreRepository,
	staffRepo domain.StaffRepository,
) *AssignStoreUseCase {
	return &AssignStoreUseCase{
		storeRepo: storeRepo,
		staffRepo: staffRepo,
	}
}

func (uc *AssignStoreUseCase) Execute(ctx context.Context, input AssignStoreInput) (*AssignStoreOutput, error) {
	storeID := strings.TrimSpace(input.StoreID)
	salesRepID := strings.TrimSpace(input.SalesRepID)

	if storeID == "" {
		return nil, domain.ErrStoreNotFound
	}
	if salesRepID == "" {
		return nil, domain.ErrStaffNotFound
	}

	store, err := uc.storeRepo.FindByID(ctx, storeID)
	if err != nil {
		return nil, fmt.Errorf("failed to find store: %w", err)
	}

	staff, err := uc.staffRepo.FindByID(ctx, salesRepID)
	if err != nil {
		return nil, fmt.Errorf("failed to find staff: %w", err)
	}

	// Enforce domain rule: only sales_rep in the same territory can be assigned
	if err := store.AssignSalesRep(staff); err != nil {
		return nil, err
	}

	if err := uc.storeRepo.Save(ctx, store); err != nil {
		return nil, fmt.Errorf("failed to save store assignment: %w", err)
	}

	return &AssignStoreOutput{
		StoreID:            store.ID,
		StoreName:          store.Name,
		AssignedSalesRepID: staff.ID,
		SalesRepName:       staff.Name,
		TerritoryID:        store.TerritoryID,
	}, nil
}
