package application_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

func TestCreateTerritory_Success(t *testing.T) {
	mockRepo := &MockTerritoryRepository{
		FindByNameFunc: func(ctx context.Context, name string) (*domain.Territory, error) {
			return nil, domain.ErrTerritoryNotFound
		},
		SaveFunc: func(ctx context.Context, territory *domain.Territory) error {
			return nil
		},
	}

	uc := application.NewCreateTerritoryUseCase(mockRepo)
	res, err := uc.Execute(context.Background(), "Wilayah Cirebon")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Name != "Wilayah Cirebon" {
		t.Errorf("expected name 'Wilayah Cirebon', got '%s'", res.Name)
	}
	if res.ID == "" {
		t.Error("expected non-empty ID")
	}
}

func TestCreateTerritory_EmptyName(t *testing.T) {
	mockRepo := &MockTerritoryRepository{}
	uc := application.NewCreateTerritoryUseCase(mockRepo)
	_, err := uc.Execute(context.Background(), "   ")
	if !errors.Is(err, domain.ErrEmptyTerritoryName) {
		t.Fatalf("expected ErrEmptyTerritoryName, got: %v", err)
	}
}

func TestCreateTerritory_DuplicateName(t *testing.T) {
	mockRepo := &MockTerritoryRepository{
		FindByNameFunc: func(ctx context.Context, name string) (*domain.Territory, error) {
			return &domain.Territory{ID: "t-1", Name: "Wilayah Bandung"}, nil
		},
	}
	uc := application.NewCreateTerritoryUseCase(mockRepo)
	_, err := uc.Execute(context.Background(), "Wilayah Bandung")
	if !errors.Is(err, domain.ErrDuplicateTerritoryName) {
		t.Fatalf("expected ErrDuplicateTerritoryName, got: %v", err)
	}
}

func TestUpdateTerritory_Success(t *testing.T) {
	mockRepo := &MockTerritoryRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Territory, error) {
			return &domain.Territory{ID: id, Name: "Wilayah Lama"}, nil
		},
		FindByNameFunc: func(ctx context.Context, name string) (*domain.Territory, error) {
			return nil, domain.ErrTerritoryNotFound
		},
		SaveFunc: func(ctx context.Context, territory *domain.Territory) error {
			return nil
		},
	}

	uc := application.NewUpdateTerritoryUseCase(mockRepo)
	res, err := uc.Execute(context.Background(), "t-1", "Wilayah Baru")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Name != "Wilayah Baru" {
		t.Errorf("expected name 'Wilayah Baru', got '%s'", res.Name)
	}
}

func TestUpdateTerritory_NotFound(t *testing.T) {
	mockRepo := &MockTerritoryRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Territory, error) {
			return nil, domain.ErrTerritoryNotFound
		},
	}

	uc := application.NewUpdateTerritoryUseCase(mockRepo)
	_, err := uc.Execute(context.Background(), "non-existent", "Wilayah Baru")
	if !errors.Is(err, domain.ErrTerritoryNotFound) {
		t.Fatalf("expected ErrTerritoryNotFound, got: %v", err)
	}
}

func TestUpdateTerritory_DuplicateConflict(t *testing.T) {
	mockRepo := &MockTerritoryRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Territory, error) {
			return &domain.Territory{ID: "t-1", Name: "Wilayah Lama"}, nil
		},
		FindByNameFunc: func(ctx context.Context, name string) (*domain.Territory, error) {
			return &domain.Territory{ID: "t-2", Name: "Wilayah Eksis"}, nil
		},
	}

	uc := application.NewUpdateTerritoryUseCase(mockRepo)
	_, err := uc.Execute(context.Background(), "t-1", "Wilayah Eksis")
	if !errors.Is(err, domain.ErrDuplicateTerritoryName) {
		t.Fatalf("expected ErrDuplicateTerritoryName, got: %v", err)
	}
}

func TestDeleteTerritory_Success(t *testing.T) {
	deletedID := ""
	mockRepo := &MockTerritoryRepository{
		DeleteFunc: func(ctx context.Context, id string) error {
			deletedID = id
			return nil
		},
	}

	uc := application.NewDeleteTerritoryUseCase(mockRepo)
	err := uc.Execute(context.Background(), "t-1")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if deletedID != "t-1" {
		t.Errorf("expected deletedID 't-1', got '%s'", deletedID)
	}
}

func TestDeleteTerritory_InUseError(t *testing.T) {
	mockRepo := &MockTerritoryRepository{
		DeleteFunc: func(ctx context.Context, id string) error {
			return domain.ErrTerritoryInUse
		},
	}

	uc := application.NewDeleteTerritoryUseCase(mockRepo)
	err := uc.Execute(context.Background(), "t-1")
	if !errors.Is(err, domain.ErrTerritoryInUse) {
		t.Fatalf("expected ErrTerritoryInUse, got: %v", err)
	}
}

func TestListTerritories_WithStats(t *testing.T) {
	now := time.Now()
	mockRepo := &MockTerritoryRepository{
		FindAllWithStatsFunc: func(ctx context.Context) ([]*domain.TerritoryWithStats, error) {
			return []*domain.TerritoryWithStats{
				{
					ID:              "t-1",
					Name:            "Bandung Barat",
					CreatedAt:       now,
					TotalStores:     101,
					TotalSalesReps:  5,
					TotalWarehouses: 1,
				},
			}, nil
		},
	}

	uc := application.NewListTerritoriesUseCase(mockRepo)
	stats, err := uc.ListWithStats(context.Background())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(stats) != 1 {
		t.Fatalf("expected 1 territory, got %d", len(stats))
	}
	if stats[0].TotalStores != 101 || stats[0].TotalSalesReps != 5 || stats[0].TotalWarehouses != 1 {
		t.Errorf("unexpected stats: %+v", stats[0])
	}
}
