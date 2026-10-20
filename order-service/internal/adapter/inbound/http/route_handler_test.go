package http_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"

	httpadapter "routeforce/order-service/internal/adapter/inbound/http"
	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

func TestRouteHandler_HandleTracking_ValidationErrors(t *testing.T) {
	uc := application.NewGetRouteTrackingUseCase(nil, nil, nil, nil)
	handler := httpadapter.NewRouteHandler(uc)

	app := fiber.New()
	app.Get("/api/v1/routes/tracking", handler.HandleTracking)

	// 1. Missing sales_rep_id
	req := httptest.NewRequest(http.MethodGet, "/api/v1/routes/tracking", nil)
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if resp.StatusCode != fiber.StatusBadRequest {
		t.Fatalf("expected HTTP 400 for missing sales_rep_id, got %d", resp.StatusCode)
	}

	// 2. Invalid date format
	req2 := httptest.NewRequest(http.MethodGet, "/api/v1/routes/tracking?sales_rep_id=rep-1&date=invalid-date", nil)
	resp2, err := app.Test(req2)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if resp2.StatusCode != fiber.StatusBadRequest {
		t.Fatalf("expected HTTP 400 for invalid date, got %d", resp2.StatusCode)
	}
}

func TestRouteHandler_HandleTracking_Success(t *testing.T) {
	territoryID := "terr-1"
	repID := "rep-1"
	staff := &domain.Staff{
		ID:          repID,
		Name:        "Test Rep",
		Email:       "rep@test.local",
		Role:        domain.RoleSalesRep,
		TerritoryID: &territoryID,
	}

	staffRepo := &MockStaffRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Staff, error) {
			return staff, nil
		},
	}
	territoryRepo := &MockTerritoryRepository{
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Territory, error) {
			return &domain.Territory{ID: id, Name: "Bandung Pusat"}, nil
		},
	}
	storeRepo := &MockStoreRepository{
		FindBySalesRepIDFunc: func(ctx context.Context, id string) ([]*domain.Store, error) {
			return []*domain.Store{
				{ID: "s1", Name: "Toko 1", Latitude: -6.9, Longitude: 107.6},
			}, nil
		},
	}
	visitRepo := &MockVisitRepository{
		FindBySalesRepAndDateFunc: func(ctx context.Context, repID string, date time.Time) ([]*domain.Visit, error) {
			return nil, nil
		},
	}

	uc := application.NewGetRouteTrackingUseCase(staffRepo, territoryRepo, storeRepo, visitRepo)
	handler := httpadapter.NewRouteHandler(uc)

	app := fiber.New()
	app.Get("/api/v1/routes/tracking", handler.HandleTracking)

	req := httptest.NewRequest(http.MethodGet, "/api/v1/routes/tracking?sales_rep_id=rep-1&date=2026-09-28&threshold=150", nil)
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if resp.StatusCode != fiber.StatusOK {
		t.Fatalf("expected HTTP 200, got %d", resp.StatusCode)
	}

	var res domain.RouteTrackingResult
	if err := json.NewDecoder(resp.Body).Decode(&res); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}

	if res.SalesRep.Name != "Test Rep" {
		t.Errorf("expected sales rep Test Rep, got %s", res.SalesRep.Name)
	}
	if len(res.Stores) != 1 {
		t.Errorf("expected 1 store, got %d", len(res.Stores))
	}
	if res.Stores[0].Status != "pending" {
		t.Errorf("expected store status pending, got %s", res.Stores[0].Status)
	}
}

// Helpers for test mocks
type MockStaffRepository struct {
	FindByIDFunc func(ctx context.Context, id string) (*domain.Staff, error)
}

func (m *MockStaffRepository) FindByID(ctx context.Context, id string) (*domain.Staff, error) {
	if m.FindByIDFunc != nil {
		return m.FindByIDFunc(ctx, id)
	}
	return nil, nil
}
func (m *MockStaffRepository) FindByEmail(ctx context.Context, email string) (*domain.Staff, error) {
	return nil, nil
}
func (m *MockStaffRepository) FindAll(ctx context.Context) ([]*domain.Staff, error) { return nil, nil }
func (m *MockStaffRepository) FindByRole(ctx context.Context, role domain.StaffRole) ([]*domain.Staff, error) {
	return nil, nil
}
func (m *MockStaffRepository) Save(ctx context.Context, staff *domain.Staff) error { return nil }

type MockVisitRepository struct {
	FindBySalesRepAndDateFunc func(ctx context.Context, repID string, date time.Time) ([]*domain.Visit, error)
}

func (m *MockVisitRepository) Save(ctx context.Context, visit *domain.Visit) error { return nil }
func (m *MockVisitRepository) FindByID(ctx context.Context, id string) (*domain.Visit, error) {
	return nil, nil
}
func (m *MockVisitRepository) FindBySalesRepAndDate(ctx context.Context, repID string, date time.Time) ([]*domain.Visit, error) {
	if m.FindBySalesRepAndDateFunc != nil {
		return m.FindBySalesRepAndDateFunc(ctx, repID, date)
	}
	return nil, nil
}
func (m *MockVisitRepository) FindActiveBySalesRep(ctx context.Context, salesRepID string) (*domain.Visit, error) {
	return nil, nil
}

type MockTerritoryRepository struct {
	FindByIDFunc func(ctx context.Context, id string) (*domain.Territory, error)
}

func (m *MockTerritoryRepository) FindByID(ctx context.Context, id string) (*domain.Territory, error) {
	if m.FindByIDFunc != nil {
		return m.FindByIDFunc(ctx, id)
	}
	return nil, nil
}
func (m *MockTerritoryRepository) FindByName(ctx context.Context, name string) (*domain.Territory, error) {
	return nil, nil
}
func (m *MockTerritoryRepository) FindAll(ctx context.Context) ([]*domain.Territory, error) {
	return nil, nil
}
func (m *MockTerritoryRepository) FindAllWithStats(ctx context.Context) ([]*domain.TerritoryWithStats, error) {
	return nil, nil
}
func (m *MockTerritoryRepository) Save(ctx context.Context, territory *domain.Territory) error {
	return nil
}
func (m *MockTerritoryRepository) Delete(ctx context.Context, id string) error { return nil }

type MockStoreRepository struct {
	FindBySalesRepIDFunc func(ctx context.Context, id string) ([]*domain.Store, error)
}

func (m *MockStoreRepository) FindByID(ctx context.Context, id string) (*domain.Store, error) {
	return nil, nil
}
func (m *MockStoreRepository) FindBySalesRepID(ctx context.Context, id string) ([]*domain.Store, error) {
	if m.FindBySalesRepIDFunc != nil {
		return m.FindBySalesRepIDFunc(ctx, id)
	}
	return nil, nil
}
func (m *MockStoreRepository) FindAll(ctx context.Context) ([]*domain.Store, error)  { return nil, nil }
func (m *MockStoreRepository) Save(ctx context.Context, store *domain.Store) error   { return nil }
func (m *MockStoreRepository) Delete(ctx context.Context, id string) (string, error) { return "", nil }
