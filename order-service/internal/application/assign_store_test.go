package application_test

import (
	"context"
	"errors"
	"testing"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type MockStoreRepository struct {
	FindByIDFunc           func(ctx context.Context, id string) (*domain.Store, error)
	FindBySalesRepIDFunc   func(ctx context.Context, salesRepID string) ([]*domain.Store, error)
	SaveFunc               func(ctx context.Context, store *domain.Store) error
	SavedStore             *domain.Store
}

func (m *MockStoreRepository) FindByID(ctx context.Context, id string) (*domain.Store, error) {
	if m.FindByIDFunc != nil {
		return m.FindByIDFunc(ctx, id)
	}
	return nil, domain.ErrStoreNotFound
}

func (m *MockStoreRepository) FindBySalesRepID(ctx context.Context, salesRepID string) ([]*domain.Store, error) {
	if m.FindBySalesRepIDFunc != nil {
		return m.FindBySalesRepIDFunc(ctx, salesRepID)
	}
	return nil, nil
}

func (m *MockStoreRepository) FindAll(ctx context.Context) ([]*domain.Store, error) {
	return nil, nil
}

func (m *MockStoreRepository) Save(ctx context.Context, store *domain.Store) error {
	m.SavedStore = store
	if m.SaveFunc != nil {
		return m.SaveFunc(ctx, store)
	}
	return nil
}

func (m *MockStoreRepository) Delete(ctx context.Context, id string) (string, error) {
	return "deleted", nil
}

// Test 1: Happy Path - Assign Sales Rep to Store in Same Territory
func TestAssignStore_Success(t *testing.T) {
	// Arrange
	territoryEast := "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"
	store, _ := domain.NewStore(
		"c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
		territoryEast,
		"Toko Berkah",
		"Jl. Cihampelas No. 10",
		-6.90, 107.60,
		10000000,
	)

	staff, _ := domain.NewStaff(
		"b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
		&territoryEast,
		"Budi Sales East",
		"budi@routeforce.local",
		"Password123!",
		domain.RoleSalesRep,
	)

	mockStoreRepo := &MockStoreRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Store, error) {
			return store, nil
		},
	}
	mockStaffRepo := &MockStaffRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Staff, error) {
			return staff, nil
		},
	}

	uc := application.NewAssignStoreUseCase(mockStoreRepo, mockStaffRepo)

	// Act
	result, err := uc.Execute(context.Background(), application.AssignStoreInput{
		StoreID:    store.ID,
		SalesRepID: staff.ID,
	})

	// Assert
	if err != nil {
		t.Fatalf("expected successful assignment, got error: %v", err)
	}
	if result == nil {
		t.Fatal("expected result not nil")
	}
	if result.AssignedSalesRepID != staff.ID {
		t.Errorf("expected assigned rep %s, got %s", staff.ID, result.AssignedSalesRepID)
	}
	if mockStoreRepo.SavedStore == nil || *mockStoreRepo.SavedStore.AssignedSalesRepID != staff.ID {
		t.Error("expected store to be persisted with assigned sales rep")
	}
}

// Test 2: Territory Mismatch (Store in East, Sales Rep in West)
func TestAssignStore_TerritoryMismatch(t *testing.T) {
	// Arrange
	territoryEast := "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"
	territoryWest := "a1eebc99-9c0b-4ef8-bb6d-6bb9bd380a12"

	store, _ := domain.NewStore(
		"c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
		territoryEast,
		"Toko Berkah",
		"Jl. Cihampelas No. 10",
		-6.90, 107.60,
		10000000,
	)

	staff, _ := domain.NewStaff(
		"b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
		&territoryWest, // Different territory!
		"Agus Sales West",
		"agus@routeforce.local",
		"Password123!",
		domain.RoleSalesRep,
	)

	mockStoreRepo := &MockStoreRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Store, error) {
			return store, nil
		},
	}
	mockStaffRepo := &MockStaffRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Staff, error) {
			return staff, nil
		},
	}

	uc := application.NewAssignStoreUseCase(mockStoreRepo, mockStaffRepo)

	// Act
	_, err := uc.Execute(context.Background(), application.AssignStoreInput{
		StoreID:    store.ID,
		SalesRepID: staff.ID,
	})

	// Assert
	if err == nil {
		t.Fatal("expected error on territory mismatch, got nil")
	}
	if !errors.Is(err, domain.ErrTerritoryMismatch) {
		t.Errorf("expected ErrTerritoryMismatch, got %v", err)
	}
}

// Test 3: Invalid Role (Assigning a Warehouse Staff to Store)
func TestAssignStore_InvalidRole(t *testing.T) {
	// Arrange
	territoryEast := "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"

	store, _ := domain.NewStore(
		"c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
		territoryEast,
		"Toko Berkah",
		"Jl. Cihampelas No. 10",
		-6.90, 107.60,
		10000000,
	)

	staff, _ := domain.NewStaff(
		"b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
		&territoryEast,
		"Doni Warehouse",
		"doni@routeforce.local",
		"Password123!",
		domain.RoleWarehouseStaff, // Warehouse staff, not sales rep!
	)

	mockStoreRepo := &MockStoreRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Store, error) {
			return store, nil
		},
	}
	mockStaffRepo := &MockStaffRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Staff, error) {
			return staff, nil
		},
	}

	uc := application.NewAssignStoreUseCase(mockStoreRepo, mockStaffRepo)

	// Act
	_, err := uc.Execute(context.Background(), application.AssignStoreInput{
		StoreID:    store.ID,
		SalesRepID: staff.ID,
	})

	// Assert
	if err == nil {
		t.Fatal("expected error for non-sales_rep staff, got nil")
	}
	if !errors.Is(err, domain.ErrInvalidStaffRole) {
		t.Errorf("expected ErrInvalidStaffRole, got %v", err)
	}
}
