package application_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type mockStaffRepoForTracking struct {
	staff *domain.Staff
	err   error
}

func (m *mockStaffRepoForTracking) FindByID(ctx context.Context, id string) (*domain.Staff, error) {
	if m.err != nil {
		return nil, m.err
	}
	return m.staff, nil
}
func (m *mockStaffRepoForTracking) FindByEmail(ctx context.Context, email string) (*domain.Staff, error) {
	return nil, nil
}
func (m *mockStaffRepoForTracking) FindAll(ctx context.Context) ([]*domain.Staff, error) {
	return nil, nil
}
func (m *mockStaffRepoForTracking) FindByRole(ctx context.Context, role domain.StaffRole) ([]*domain.Staff, error) {
	return nil, nil
}
func (m *mockStaffRepoForTracking) Save(ctx context.Context, staff *domain.Staff) error {
	return nil
}

type mockVisitRepoForTracking struct {
	visits []*domain.Visit
	err    error
}

func (m *mockVisitRepoForTracking) Save(ctx context.Context, visit *domain.Visit) error {
	return nil
}
func (m *mockVisitRepoForTracking) FindByID(ctx context.Context, id string) (*domain.Visit, error) {
	return nil, nil
}
func (m *mockVisitRepoForTracking) FindBySalesRepAndDate(ctx context.Context, salesRepID string, date time.Time) ([]*domain.Visit, error) {
	if m.err != nil {
		return nil, m.err
	}
	return m.visits, nil
}
func (m *mockVisitRepoForTracking) FindActiveBySalesRep(ctx context.Context, salesRepID string) (*domain.Visit, error) {
	return nil, nil
}

func TestGetRouteTrackingUseCase_SuccessWithGeofence(t *testing.T) {
	ctx := context.Background()
	territoryID := "terr-100"
	salesRepID := "rep-100"

	staff := &domain.Staff{
		ID:          salesRepID,
		Name:        "Budi Sales",
		Email:       "budi@routeforce.local",
		Role:        domain.RoleSalesRep,
		TerritoryID: &territoryID,
	}

	territoryRepo := &MockTerritoryRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Territory, error) {
			return &domain.Territory{ID: id, Name: "Bandung Timur"}, nil
		},
	}

	store1 := &domain.Store{
		ID:        "store-1",
		Name:      "Toko Berkah",
		Address:   "Jl. Cibiru No. 1",
		Latitude:  -6.9320,
		Longitude: 107.7180,
	}
	store2 := &domain.Store{
		ID:        "store-2",
		Name:      "Toko Sejahtera",
		Address:   "Jl. Cibiru No. 10",
		Latitude:  -6.9350,
		Longitude: 107.7200,
	}

	storeRepo := &MockStoreRepository{
		FindBySalesRepIDFunc: func(ctx context.Context, repID string) ([]*domain.Store, error) {
			return []*domain.Store{store1, store2}, nil
		},
	}

	now := time.Now().UTC()
	checkout := now.Add(20 * time.Minute)

	// Visit 1: Valid check-in within ~15 meters
	v1, _ := domain.NewVisit("v-1", "store-1", salesRepID, now, -6.9321, 107.7181)
	_ = v1.Checkout(checkout)

	// Visit 2: Geofence violation (~600m away)
	v2, _ := domain.NewVisit("v-2", "store-2", salesRepID, now, -6.9400, 107.7250)

	visitRepo := &mockVisitRepoForTracking{
		visits: []*domain.Visit{v1, v2},
	}

	uc := application.NewGetRouteTrackingUseCase(
		&mockStaffRepoForTracking{staff: staff},
		territoryRepo,
		storeRepo,
		visitRepo,
	)

	result, err := uc.Execute(ctx, salesRepID, now, 100.0)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if result.SalesRep.Name != "Budi Sales" {
		t.Errorf("expected sales rep Budi Sales, got %s", result.SalesRep.Name)
	}
	if result.SalesRep.TerritoryName != "Bandung Timur" {
		t.Errorf("expected territory Bandung Timur, got %s", result.SalesRep.TerritoryName)
	}
	if result.Summary.TotalStores != 2 {
		t.Errorf("expected 2 total stores, got %d", result.Summary.TotalStores)
	}
	if result.Summary.VisitedStores != 1 {
		t.Errorf("expected 1 visited store, got %d", result.Summary.VisitedStores)
	}
	if result.Summary.InProgressStores != 1 {
		t.Errorf("expected 1 in_progress store, got %d", result.Summary.InProgressStores)
	}

	// Geofence check
	if len(result.Stores) != 2 {
		t.Fatalf("expected 2 store items, got %d", len(result.Stores))
	}

	// Store 1: within 100m => valid
	if !result.Stores[0].IsGeofenceValid {
		t.Errorf("expected store 1 geofence to be valid (dist: %.1f)", result.Stores[0].DistanceMeters)
	}

	// Store 2: > 100m => violation
	if result.Stores[1].IsGeofenceValid {
		t.Errorf("expected store 2 geofence to be invalid (dist: %.1f)", result.Stores[1].DistanceMeters)
	}
	if result.Summary.GeofenceViolationsCount != 1 {
		t.Errorf("expected 1 geofence violation, got %d", result.Summary.GeofenceViolationsCount)
	}
}

func TestGetRouteTrackingUseCase_SalesRepNotFound(t *testing.T) {
	uc := application.NewGetRouteTrackingUseCase(
		&mockStaffRepoForTracking{err: errors.New("not found")},
		&MockTerritoryRepository{},
		&MockStoreRepository{},
		&mockVisitRepoForTracking{},
	)

	_, err := uc.Execute(context.Background(), "unknown-rep", time.Now(), 100.0)
	if err == nil {
		t.Fatalf("expected error when sales rep not found, got nil")
	}
}
