package application

import (
	"context"
	"fmt"
	"strings"

	"routeforce/order-service/internal/domain"
)

type UpdateStoreInput struct {
	StoreID            string   `json:"store_id"`
	Name               *string  `json:"name,omitempty"`
	Address            *string  `json:"address,omitempty"`
	TerritoryID        *string  `json:"territory_id,omitempty"`
	Latitude           *float64 `json:"latitude,omitempty"`
	Longitude          *float64 `json:"longitude,omitempty"`
	CreditLimit        *float64 `json:"credit_limit,omitempty"`
	AssignedSalesRepID *string  `json:"assigned_sales_rep_id,omitempty"`
}

type UpdateStoreUseCase struct {
	storeRepo     domain.StoreRepository
	territoryRepo domain.TerritoryRepository
	staffRepo     domain.StaffRepository
}

func NewUpdateStoreUseCase(
	storeRepo domain.StoreRepository,
	territoryRepo domain.TerritoryRepository,
	staffRepo domain.StaffRepository,
) *UpdateStoreUseCase {
	return &UpdateStoreUseCase{
		storeRepo:     storeRepo,
		territoryRepo: territoryRepo,
		staffRepo:     staffRepo,
	}
}

func (uc *UpdateStoreUseCase) Execute(ctx context.Context, input UpdateStoreInput) (*domain.Store, error) {
	storeID := strings.TrimSpace(input.StoreID)
	if storeID == "" {
		return nil, domain.ErrStoreNotFound
	}

	store, err := uc.storeRepo.FindByID(ctx, storeID)
	if err != nil {
		return nil, fmt.Errorf("failed to find store: %w", err)
	}

	// 1. Territory change
	if input.TerritoryID != nil && strings.TrimSpace(*input.TerritoryID) != "" {
		newTerritoryID := strings.TrimSpace(*input.TerritoryID)
		if newTerritoryID != store.TerritoryID {
			if uc.territoryRepo != nil {
				if _, err := uc.territoryRepo.FindByID(ctx, newTerritoryID); err != nil {
					return nil, fmt.Errorf("invalid territory: %w", err)
				}
			}
			if err := store.ChangeTerritory(newTerritoryID); err != nil {
				return nil, err
			}
		}
	}

	// 2. Details update (name, address, coordinates, credit limit)
	name := store.Name
	if input.Name != nil {
		name = *input.Name
	}
	address := store.Address
	if input.Address != nil {
		address = *input.Address
	}
	lat := store.Latitude
	if input.Latitude != nil {
		lat = *input.Latitude
	}
	lng := store.Longitude
	if input.Longitude != nil {
		lng = *input.Longitude
	}
	creditLimit := store.CreditLimit
	if input.CreditLimit != nil {
		creditLimit = *input.CreditLimit
	}

	if err := store.UpdateDetails(name, address, lat, lng, creditLimit); err != nil {
		return nil, err
	}

	// 3. Sales Rep assignment or unassignment
	if input.AssignedSalesRepID != nil {
		repID := strings.TrimSpace(*input.AssignedSalesRepID)
		if repID == "" || repID == "unassigned" {
			store.UnassignSalesRep()
		} else {
			staff, err := uc.staffRepo.FindByID(ctx, repID)
			if err != nil {
				return nil, fmt.Errorf("failed to find sales rep: %w", err)
			}
			if err := store.AssignSalesRep(staff); err != nil {
				return nil, err
			}
		}
	}

	if err := uc.storeRepo.Save(ctx, store); err != nil {
		return nil, fmt.Errorf("failed to save store update: %w", err)
	}

	// Return refreshed store
	savedStore, err := uc.storeRepo.FindByID(ctx, store.ID)
	if err == nil && savedStore != nil {
		return savedStore, nil
	}

	return store, nil
}
