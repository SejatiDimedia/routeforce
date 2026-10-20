package application

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"routeforce/order-service/internal/domain"
)

type CreateStoreInput struct {
	Name               string   `json:"name"`
	Address            string   `json:"address"`
	TerritoryID        string   `json:"territory_id"`
	Latitude           float64  `json:"latitude"`
	Longitude          float64  `json:"longitude"`
	CreditLimit        float64  `json:"credit_limit"`
	AssignedSalesRepID *string  `json:"assigned_sales_rep_id,omitempty"`
}

type CreateStoreUseCase struct {
	storeRepo     domain.StoreRepository
	territoryRepo domain.TerritoryRepository
	staffRepo     domain.StaffRepository
}

func NewCreateStoreUseCase(
	storeRepo domain.StoreRepository,
	territoryRepo domain.TerritoryRepository,
	staffRepo domain.StaffRepository,
) *CreateStoreUseCase {
	return &CreateStoreUseCase{
		storeRepo:     storeRepo,
		territoryRepo: territoryRepo,
		staffRepo:     staffRepo,
	}
}

func (uc *CreateStoreUseCase) Execute(ctx context.Context, input CreateStoreInput) (*domain.Store, error) {
	if strings.TrimSpace(input.TerritoryID) == "" {
		return nil, errors.New("territory_id is required")
	}

	// Validate territory exists if territoryRepo provided
	if uc.territoryRepo != nil {
		_, err := uc.territoryRepo.FindByID(ctx, input.TerritoryID)
		if err != nil {
			return nil, fmt.Errorf("invalid territory: %w", err)
		}
	}

	store, err := domain.NewStore(
		"",
		input.TerritoryID,
		input.Name,
		input.Address,
		input.Latitude,
		input.Longitude,
		input.CreditLimit,
	)
	if err != nil {
		return nil, err
	}

	// Optional sales rep assignment
	if input.AssignedSalesRepID != nil && strings.TrimSpace(*input.AssignedSalesRepID) != "" {
		salesRepID := strings.TrimSpace(*input.AssignedSalesRepID)
		staff, err := uc.staffRepo.FindByID(ctx, salesRepID)
		if err != nil {
			return nil, fmt.Errorf("failed to find sales rep: %w", err)
		}
		if err := store.AssignSalesRep(staff); err != nil {
			return nil, err
		}
	}

	if err := uc.storeRepo.Save(ctx, store); err != nil {
		return nil, fmt.Errorf("failed to save store: %w", err)
	}

	// Return fresh store with territory and rep names populated
	savedStore, err := uc.storeRepo.FindByID(ctx, store.ID)
	if err == nil && savedStore != nil {
		return savedStore, nil
	}

	return store, nil
}
