package grpc

import (
	"context"
	"sync"
	"testing"
	"time"

	inventoryv1 "routeforce/inventory-service/gen/proto/inventory/v1"
	"routeforce/inventory-service/internal/application"
	"routeforce/inventory-service/internal/domain"
)

type mockLockManager struct {
	mu sync.Mutex
}

func (m *mockLockManager) AcquireLock(ctx context.Context, key string, ttl time.Duration) (func(), error) {
	m.mu.Lock()
	return func() {
		m.mu.Unlock()
	}, nil
}

type mockStockRepository struct {
	mu           sync.RWMutex
	warehouses   map[string]*domain.Warehouse
	stocks       map[string]*domain.WarehouseStock
	reservations map[string]*domain.StockReservation
	mutations    map[string][]*domain.StockMutation
}

func newMockStockRepo() *mockStockRepository {
	return &mockStockRepository{
		warehouses:   make(map[string]*domain.Warehouse),
		stocks:       make(map[string]*domain.WarehouseStock),
		reservations: make(map[string]*domain.StockReservation),
		mutations:    make(map[string][]*domain.StockMutation),
	}
}

func (m *mockStockRepository) FindWarehouseByID(ctx context.Context, id string) (*domain.Warehouse, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	w, ok := m.warehouses[id]
	if !ok {
		return nil, domain.ErrWarehouseNotFound
	}
	return w, nil
}

func (m *mockStockRepository) FindWarehouseByTerritoryID(ctx context.Context, territoryID string) (*domain.Warehouse, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	for _, w := range m.warehouses {
		if w.TerritoryID == territoryID {
			return w, nil
		}
	}
	return nil, domain.ErrWarehouseNotFound
}

func (m *mockStockRepository) GetStock(ctx context.Context, warehouseID, productID string) (*domain.WarehouseStock, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	key := warehouseID + ":" + productID
	s, ok := m.stocks[key]
	if !ok {
		return nil, domain.ErrStockNotFound
	}
	return s, nil
}

func (m *mockStockRepository) GetStockByID(ctx context.Context, warehouseStockID string) (*domain.WarehouseStock, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	for _, s := range m.stocks {
		if s.ID == warehouseStockID {
			return s, nil
		}
	}
	return nil, domain.ErrStockNotFound
}

func (m *mockStockRepository) GetActiveReservedQty(ctx context.Context, warehouseStockID string) (float64, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	var total float64
	now := time.Now().UTC()
	for _, r := range m.reservations {
		if r.WarehouseStockID == warehouseStockID && r.IsActive(now) {
			total += r.QtyReserved
		}
	}
	return total, nil
}

func (m *mockStockRepository) CreateReservation(ctx context.Context, res *domain.StockReservation) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.reservations[res.ID] = res
	return nil
}

func (m *mockStockRepository) FindReservationsByOrderID(ctx context.Context, orderID string) ([]*domain.StockReservation, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	var list []*domain.StockReservation
	for _, r := range m.reservations {
		if r.OrderID == orderID {
			list = append(list, r)
		}
	}
	return list, nil
}

func (m *mockStockRepository) ReleaseReservationsByOrderID(_ context.Context, orderID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, reservation := range m.reservations {
		if reservation.OrderID == orderID && reservation.Status == domain.ReservationStatusReserved {
			_ = reservation.Release(time.Now().UTC())
		}
	}
	return nil
}

func (m *mockStockRepository) UpdateReservationStatus(ctx context.Context, id string, status domain.ReservationStatus) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	r, ok := m.reservations[id]
	if !ok {
		return domain.ErrReservationNotFound
	}
	r.Status = status
	r.UpdatedAt = time.Now().UTC()
	return nil
}

func (m *mockStockRepository) ConfirmReservationAndDeductStock(ctx context.Context, res *domain.StockReservation, mutation *domain.StockMutation) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	var targetStock *domain.WarehouseStock
	for _, s := range m.stocks {
		if s.ID == res.WarehouseStockID {
			targetStock = s
			break
		}
	}
	if targetStock == nil {
		return domain.ErrStockNotFound
	}

	if err := targetStock.Deduct(res.QtyReserved); err != nil {
		return err
	}

	res.Status = domain.ReservationStatusConfirmed
	res.UpdatedAt = time.Now().UTC()

	m.mutations[res.WarehouseStockID] = append(m.mutations[res.WarehouseStockID], mutation)
	return nil
}

func (m *mockStockRepository) ListWarehouseStocks(ctx context.Context, warehouseID string) ([]*domain.WarehouseStock, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	var list []*domain.WarehouseStock
	for _, s := range m.stocks {
		if s.WarehouseID == warehouseID {
			list = append(list, s)
		}
	}
	return list, nil
}

func (m *mockStockRepository) ListMutations(ctx context.Context, warehouseStockID string) ([]*domain.StockMutation, error) {
	return nil, nil
}

func setupTestServer() (*InventoryGrpcServer, *mockStockRepository) {
	repo := newMockStockRepo()
	lockMgr := &mockLockManager{}

	w, _ := domain.NewWarehouse("wh-1", "Gudang Utama", "terr-1")
	repo.warehouses[w.ID] = w

	s1, _ := domain.NewWarehouseStock("stock-1", "wh-1", "prod-minyak", 100)
	repo.stocks["wh-1:prod-minyak"] = s1

	reserveUC := application.NewReserveStockUseCase(repo, lockMgr)
	confirmUC := application.NewConfirmStockUseCase(repo, lockMgr)
	releaseUC := application.NewReleaseStockUseCase(repo)
	getStockUC := application.NewGetStockUseCase(repo)

	server := NewInventoryGrpcServer(reserveUC, confirmUC, releaseUC, getStockUC)
	return server, repo
}

func TestInventoryGrpcServer_ReserveStock(t *testing.T) {
	server, _ := setupTestServer()
	ctx := context.Background()

	req := &inventoryv1.ReserveStockRequest{
		OrderId:     "ord-999",
		WarehouseId: "wh-1",
		Items: []*inventoryv1.StockItem{
			{ProductId: "prod-minyak", Qty: 10},
		},
		TtlSeconds: 900,
	}

	res, err := server.ReserveStock(ctx, req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Success {
		t.Fatalf("expected success true, got false, reason: %s", res.Reason)
	}
}

func TestInventoryGrpcServer_ConfirmStock(t *testing.T) {
	server, repo := setupTestServer()
	ctx := context.Background()

	// Seed active reservation
	resObj, _ := domain.NewStockReservation("res-1", "stock-1", "ord-999", 10, time.Now().Add(15*time.Minute))
	repo.reservations[resObj.ID] = resObj

	req := &inventoryv1.ConfirmStockRequest{
		OrderId: "ord-999",
	}

	res, err := server.ConfirmStock(ctx, req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Success {
		t.Fatalf("expected success true, got false, reason: %s", res.Reason)
	}
}

func TestInventoryGrpcServer_ReleaseStock(t *testing.T) {
	server, repo := setupTestServer()
	ctx := context.Background()

	// Seed active reservation
	resObj, _ := domain.NewStockReservation("res-1", "stock-1", "ord-999", 10, time.Now().Add(15*time.Minute))
	repo.reservations[resObj.ID] = resObj

	req := &inventoryv1.ReleaseStockRequest{
		OrderId: "ord-999",
		Reason:  "Customer cancellation",
	}

	res, err := server.ReleaseStock(ctx, req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Success {
		t.Fatalf("expected success true, got false")
	}
}

func TestInventoryGrpcServer_GetStock(t *testing.T) {
	server, _ := setupTestServer()
	ctx := context.Background()

	req := &inventoryv1.GetStockRequest{
		WarehouseId: "wh-1",
		ProductId:   "prod-minyak",
	}

	res, err := server.GetStock(ctx, req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.CurrentStock != 100 || res.AvailableStock != 100 {
		t.Fatalf("expected stock 100, got current: %f, available: %f", res.CurrentStock, res.AvailableStock)
	}
}
