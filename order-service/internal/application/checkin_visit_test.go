package application_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

// In-memory mock for domain.VisitRepository
type mockVisitRepository struct {
	visits map[string]*domain.Visit
}

func newMockVisitRepository() *mockVisitRepository {
	return &mockVisitRepository{
		visits: make(map[string]*domain.Visit),
	}
}

func (m *mockVisitRepository) Save(ctx context.Context, visit *domain.Visit) error {
	m.visits[visit.ID] = visit
	return nil
}

func (m *mockVisitRepository) FindByID(ctx context.Context, id string) (*domain.Visit, error) {
	v, exists := m.visits[id]
	if !exists {
		return nil, domain.ErrVisitNotFound
	}
	return v, nil
}

func (m *mockVisitRepository) FindBySalesRepAndDate(ctx context.Context, salesRepID string, date time.Time) ([]*domain.Visit, error) {
	var result []*domain.Visit
	for _, v := range m.visits {
		if v.SalesRepID == salesRepID {
			result = append(result, v)
		}
	}
	return result, nil
}

func (m *mockVisitRepository) FindActiveBySalesRep(ctx context.Context, salesRepID string) (*domain.Visit, error) {
	for _, v := range m.visits {
		if v.SalesRepID == salesRepID && !v.IsCheckedOut() {
			return v, nil
		}
	}
	return nil, nil
}

// In-memory mock for domain.StoreRepository
type mockStoreRepository struct {
	stores map[string]*domain.Store
}

func newMockStoreRepository() *mockStoreRepository {
	return &mockStoreRepository{
		stores: make(map[string]*domain.Store),
	}
}

func (m *mockStoreRepository) FindByID(ctx context.Context, id string) (*domain.Store, error) {
	s, exists := m.stores[id]
	if !exists {
		return nil, errors.New("store not found")
	}
	return s, nil
}

func (m *mockStoreRepository) FindBySalesRepID(ctx context.Context, salesRepID string) ([]*domain.Store, error) {
	var result []*domain.Store
	for _, s := range m.stores {
		if s.AssignedSalesRepID != nil && *s.AssignedSalesRepID == salesRepID {
			result = append(result, s)
		}
	}
	return result, nil
}

func (m *mockStoreRepository) FindAll(ctx context.Context) ([]*domain.Store, error) {
	var result []*domain.Store
	for _, s := range m.stores {
		result = append(result, s)
	}
	return result, nil
}

func (m *mockStoreRepository) Save(ctx context.Context, store *domain.Store) error {
	m.stores[store.ID] = store
	return nil
}

func (m *mockStoreRepository) Delete(ctx context.Context, id string) (string, error) {
	delete(m.stores, id)
	return "deleted", nil
}

func TestCheckinVisit_Success_WithClientULID(t *testing.T) {
	testStore := &domain.Store{
		ID:          "store-uuid-001",
		TerritoryID: "territory-uuid-001",
		Name:        "Toko Berkah Jaya",
		Latitude:    -6.8912,
		Longitude:   107.5982,
	}

	storeRepo := newMockStoreRepository()
	_ = storeRepo.Save(context.Background(), testStore)
	visitRepo := newMockVisitRepository()

	useCase := application.NewCheckinVisitUseCase(visitRepo, storeRepo)

	clientULID := "01HZY3K8N9QXR7VW2M4F8D6T5P"
	checkinTime := time.Date(2026, 9, 23, 8, 30, 0, 0, time.UTC)
	input := application.CheckinVisitInput{
		VisitID:         clientULID,
		StoreID:         "store-uuid-001",
		SalesRepID:      "rep-uuid-101",
		CheckinAtClient: checkinTime,
		CheckinLat:      -6.8912,
		CheckinLng:      107.5982,
	}

	// Act
	output, err := useCase.Execute(context.Background(), input)

	// Assert
	if err != nil {
		t.Fatalf("expected no error, got: %v", err)
	}
	if output.VisitID != clientULID {
		t.Errorf("expected VisitID %s, got: %s", clientULID, output.VisitID)
	}
	if output.StoreID != "store-uuid-001" {
		t.Errorf("expected StoreID store-uuid-001, got: %s", output.StoreID)
	}
	if output.SalesRepID != "rep-uuid-101" {
		t.Errorf("expected SalesRepID rep-uuid-101, got: %s", output.SalesRepID)
	}
	if output.DistanceMeters > 5.0 {
		t.Errorf("expected distance <= 5 meters, got: %f", output.DistanceMeters)
	}
	if output.SyncedAt.IsZero() {
		t.Errorf("expected SyncedAt to be set")
	}

	// Verify persisted entity
	persisted, exists := visitRepo.visits[clientULID]
	if !exists {
		t.Fatalf("expected visit to be persisted in repository")
	}
	if persisted.CheckinLat != -6.8912 || persisted.CheckinLng != 107.5982 {
		t.Errorf("persisted coordinates do not match input")
	}
}

func TestCheckinVisit_Success_AutoGeneratesULID(t *testing.T) {
	// Arrange
	testStore := &domain.Store{
		ID:          "store-uuid-002",
		TerritoryID: "territory-uuid-001",
		Name:        "Toko Mini",
	}
	storeRepo := newMockStoreRepository()
	_ = storeRepo.Save(context.Background(), testStore)
	visitRepo := newMockVisitRepository()

	useCase := application.NewCheckinVisitUseCase(visitRepo, storeRepo)

	input := application.CheckinVisitInput{
		VisitID:         "", // Empty ID -> trigger auto ULID generation
		StoreID:         "store-uuid-002",
		SalesRepID:      "rep-uuid-101",
		CheckinAtClient: time.Now().UTC(),
		CheckinLat:      -6.9000,
		CheckinLng:      107.6000,
	}

	// Act
	output, err := useCase.Execute(context.Background(), input)

	// Assert
	if err != nil {
		t.Fatalf("expected no error, got: %v", err)
	}
	if len(output.VisitID) != 26 {
		t.Errorf("expected auto-generated ULID of length 26, got length %d (%s)", len(output.VisitID), output.VisitID)
	}
}

func TestCheckinVisit_StoreNotFound(t *testing.T) {
	// Arrange
	storeRepo := newMockStoreRepository()
	visitRepo := newMockVisitRepository()
	useCase := application.NewCheckinVisitUseCase(visitRepo, storeRepo)

	input := application.CheckinVisitInput{
		StoreID:         "non-existent-store",
		SalesRepID:      "rep-uuid-101",
		CheckinAtClient: time.Now().UTC(),
		CheckinLat:      -6.9000,
		CheckinLng:      107.6000,
	}

	// Act
	_, err := useCase.Execute(context.Background(), input)

	// Assert
	if err == nil {
		t.Fatalf("expected error for non-existent store, got nil")
	}
	if !strings.Contains(err.Error(), "store not found") {
		t.Errorf("expected 'store not found' error message, got: %v", err)
	}
}

func TestCheckinVisit_InvalidCoordinates(t *testing.T) {
	// Arrange
	testStore := &domain.Store{
		ID:          "store-uuid-003",
		TerritoryID: "territory-uuid-001",
		Name:        "Toko Sejahtera",
	}
	storeRepo := newMockStoreRepository()
	_ = storeRepo.Save(context.Background(), testStore)
	visitRepo := newMockVisitRepository()
	useCase := application.NewCheckinVisitUseCase(visitRepo, storeRepo)

	// Out-of-bounds coordinates test cases
	testCases := []struct {
		name string
		lat  float64
		lng  float64
	}{
		{"LatTooHigh", 95.0, 107.0},
		{"LatTooLow", -95.0, 107.0},
		{"LngTooHigh", -6.0, 185.0},
		{"LngTooLow", -6.0, -185.0},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			input := application.CheckinVisitInput{
				StoreID:         "store-uuid-003",
				SalesRepID:      "rep-uuid-101",
				CheckinAtClient: time.Now().UTC(),
				CheckinLat:      tc.lat,
				CheckinLng:      tc.lng,
			}

			// Act
			_, err := useCase.Execute(context.Background(), input)

			// Assert
			if !errors.Is(err, domain.ErrInvalidCoordinates) {
				t.Errorf("expected ErrInvalidCoordinates, got: %v", err)
			}
		})
	}
}
