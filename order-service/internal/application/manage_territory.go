package application

import (
	"context"
	"strings"

	"routeforce/order-service/internal/domain"
)

type CreateTerritoryUseCase struct {
	territoryRepo domain.TerritoryRepository
}

func NewCreateTerritoryUseCase(territoryRepo domain.TerritoryRepository) *CreateTerritoryUseCase {
	return &CreateTerritoryUseCase{territoryRepo: territoryRepo}
}

func (uc *CreateTerritoryUseCase) Execute(ctx context.Context, name string) (*domain.Territory, error) {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		return nil, domain.ErrEmptyTerritoryName
	}

	// Check if territory name already exists
	existing, err := uc.territoryRepo.FindByName(ctx, cleanName)
	if err == nil && existing != nil {
		return nil, domain.ErrDuplicateTerritoryName
	}

	terr, err := domain.NewTerritory("", cleanName)
	if err != nil {
		return nil, err
	}

	if err := uc.territoryRepo.Save(ctx, terr); err != nil {
		return nil, err
	}

	return terr, nil
}

type UpdateTerritoryUseCase struct {
	territoryRepo domain.TerritoryRepository
}

func NewUpdateTerritoryUseCase(territoryRepo domain.TerritoryRepository) *UpdateTerritoryUseCase {
	return &UpdateTerritoryUseCase{territoryRepo: territoryRepo}
}

func (uc *UpdateTerritoryUseCase) Execute(ctx context.Context, id, name string) (*domain.Territory, error) {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		return nil, domain.ErrEmptyTerritoryName
	}

	terr, err := uc.territoryRepo.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}

	if !strings.EqualFold(strings.TrimSpace(terr.Name), cleanName) {
		existing, err := uc.territoryRepo.FindByName(ctx, cleanName)
		if err == nil && existing != nil && existing.ID != terr.ID {
			return nil, domain.ErrDuplicateTerritoryName
		}
	}

	if err := terr.Rename(cleanName); err != nil {
		return nil, err
	}

	if err := uc.territoryRepo.Save(ctx, terr); err != nil {
		return nil, err
	}

	return terr, nil
}

type DeleteTerritoryUseCase struct {
	territoryRepo domain.TerritoryRepository
}

func NewDeleteTerritoryUseCase(territoryRepo domain.TerritoryRepository) *DeleteTerritoryUseCase {
	return &DeleteTerritoryUseCase{territoryRepo: territoryRepo}
}

func (uc *DeleteTerritoryUseCase) Execute(ctx context.Context, id string) error {
	return uc.territoryRepo.Delete(ctx, id)
}

type ListTerritoriesUseCase struct {
	territoryRepo domain.TerritoryRepository
}

func NewListTerritoriesUseCase(territoryRepo domain.TerritoryRepository) *ListTerritoriesUseCase {
	return &ListTerritoriesUseCase{territoryRepo: territoryRepo}
}

func (uc *ListTerritoriesUseCase) ListAll(ctx context.Context) ([]*domain.Territory, error) {
	return uc.territoryRepo.FindAll(ctx)
}

func (uc *ListTerritoriesUseCase) ListWithStats(ctx context.Context) ([]*domain.TerritoryWithStats, error) {
	return uc.territoryRepo.FindAllWithStats(ctx)
}
