package application_test

import (
	"context"
	"errors"
	"testing"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type MockTerritoryRepository struct {
	FindByIDFunc         func(ctx context.Context, id string) (*domain.Territory, error)
	FindByNameFunc       func(ctx context.Context, name string) (*domain.Territory, error)
	FindAllFunc          func(ctx context.Context) ([]*domain.Territory, error)
	FindAllWithStatsFunc func(ctx context.Context) ([]*domain.TerritoryWithStats, error)
	SaveFunc             func(ctx context.Context, territory *domain.Territory) error
	DeleteFunc           func(ctx context.Context, id string) error
}

func (m *MockTerritoryRepository) FindByID(ctx context.Context, id string) (*domain.Territory, error) {
	if m.FindByIDFunc != nil {
		return m.FindByIDFunc(ctx, id)
	}
	return &domain.Territory{ID: id, Name: "Mock Territory"}, nil
}

func (m *MockTerritoryRepository) FindByName(ctx context.Context, name string) (*domain.Territory, error) {
	if m.FindByNameFunc != nil {
		return m.FindByNameFunc(ctx, name)
	}
	return nil, domain.ErrTerritoryNotFound
}

func (m *MockTerritoryRepository) FindAll(ctx context.Context) ([]*domain.Territory, error) {
	if m.FindAllFunc != nil {
		return m.FindAllFunc(ctx)
	}
	return nil, nil
}

func (m *MockTerritoryRepository) FindAllWithStats(ctx context.Context) ([]*domain.TerritoryWithStats, error) {
	if m.FindAllWithStatsFunc != nil {
		return m.FindAllWithStatsFunc(ctx)
	}
	return nil, nil
}

func (m *MockTerritoryRepository) Save(ctx context.Context, territory *domain.Territory) error {
	if m.SaveFunc != nil {
		return m.SaveFunc(ctx, territory)
	}
	return nil
}

func (m *MockTerritoryRepository) Delete(ctx context.Context, id string) error {
	if m.DeleteFunc != nil {
		return m.DeleteFunc(ctx, id)
	}
	return nil
}

func TestCreateStore_Success(t *testing.T) {
	territoryID := "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"
	repID := "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22"

	staff, _ := domain.NewStaff(
		repID,
		&territoryID,
		"Budi Sales",
		"budi@routeforce.local",
		"Secret123!",
		domain.RoleSalesRep,
	)

	mockStoreRepo := &MockStoreRepository{}
	mockTerritoryRepo := &MockTerritoryRepository{}
	mockStaffRepo := &MockStaffRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Staff, error) {
			if id == repID {
				return staff, nil
			}
			return nil, domain.ErrStaffNotFound
		},
	}

	uc := application.NewCreateStoreUseCase(mockStoreRepo, mockTerritoryRepo, mockStaffRepo)

	res, err := uc.Execute(context.Background(), application.CreateStoreInput{
		Name:               "Toko Baru Sejahtera",
		Address:            "Jl. Riau No. 10, Bandung",
		TerritoryID:        territoryID,
		Latitude:           -6.9123,
		Longitude:          107.6123,
		CreditLimit:        30000000,
		AssignedSalesRepID: &repID,
	})

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Name != "Toko Baru Sejahtera" {
		t.Errorf("expected name 'Toko Baru Sejahtera', got %s", res.Name)
	}
	if res.CreditLimit != 30000000 {
		t.Errorf("expected credit limit 30000000, got %f", res.CreditLimit)
	}
	if res.AssignedSalesRepID == nil || *res.AssignedSalesRepID != repID {
		t.Errorf("expected assigned sales rep %s", repID)
	}
}

func TestCreateStore_ValidationError(t *testing.T) {
	mockStoreRepo := &MockStoreRepository{}
	mockTerritoryRepo := &MockTerritoryRepository{}
	mockStaffRepo := &MockStaffRepository{}

	uc := application.NewCreateStoreUseCase(mockStoreRepo, mockTerritoryRepo, mockStaffRepo)

	// Missing territory
	_, err := uc.Execute(context.Background(), application.CreateStoreInput{
		Name:        "Toko X",
		Address:     "Jl. X",
		TerritoryID: "",
	})
	if err == nil {
		t.Error("expected error for empty territory_id")
	}

	// Empty name
	_, err = uc.Execute(context.Background(), application.CreateStoreInput{
		Name:        "",
		Address:     "Jl. X",
		TerritoryID: "t-1",
	})
	if !errors.Is(err, domain.ErrEmptyStoreName) {
		t.Errorf("expected ErrEmptyStoreName, got %v", err)
	}
}

func TestUpdateStore_Success(t *testing.T) {
	territoryID := "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"
	repID := "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22"

	store, _ := domain.NewStore(
		"store-1",
		territoryID,
		"Toko Sumber Rejeki",
		"Jl. A Yani",
		-6.91, 107.63,
		0, // Currently 0 credit limit
	)

	staff, _ := domain.NewStaff(
		repID,
		&territoryID,
		"Budi Sales",
		"budi@routeforce.local",
		"Secret123!",
		domain.RoleSalesRep,
	)

	mockStoreRepo := &MockStoreRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Store, error) {
			return store, nil
		},
	}
	mockTerritoryRepo := &MockTerritoryRepository{}
	mockStaffRepo := &MockStaffRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Staff, error) {
			return staff, nil
		},
	}

	uc := application.NewUpdateStoreUseCase(mockStoreRepo, mockTerritoryRepo, mockStaffRepo)

	newCreditLimit := 50000000.0
	res, err := uc.Execute(context.Background(), application.UpdateStoreInput{
		StoreID:            "store-1",
		CreditLimit:        &newCreditLimit,
		AssignedSalesRepID: &repID,
	})

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.CreditLimit != 50000000.0 {
		t.Errorf("expected credit limit updated to 50000000, got %f", res.CreditLimit)
	}
	if res.AssignedSalesRepID == nil || *res.AssignedSalesRepID != repID {
		t.Errorf("expected sales rep assigned to %s", repID)
	}

	// Test Unassigning
	unassigned := "unassigned"
	res2, err := uc.Execute(context.Background(), application.UpdateStoreInput{
		StoreID:            "store-1",
		AssignedSalesRepID: &unassigned,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res2.AssignedSalesRepID != nil {
		t.Errorf("expected assigned sales rep to be nil after unassigning, got %v", res2.AssignedSalesRepID)
	}
}
