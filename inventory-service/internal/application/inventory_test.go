package application_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"routeforce/inventory-service/internal/application"
	"routeforce/inventory-service/internal/domain"
)

// MockLockManager provides in-memory mutex locking for unit testing.
type MockLockManager struct {
	mu    sync.Mutex
	locks map[string]*sync.Mutex
}

func NewMockLockManager() *MockLockManager {
	return &MockLockManager{
		locks: make(map[string]*sync.Mutex),
	}
}

func (m *MockLockManager) AcquireLock(ctx context.Context, key string, ttl time.Duration) (func(), error) {
	m.mu.Lock()
	lk, exists := m.locks[key]
	if !exists {
		lk = &sync.Mutex{}
		m.locks[key] = lk
	}
	m.mu.Unlock()

	lk.Lock()
	return func() {
		lk.Unlock()
	}, nil
}

// MockStockRepository provides in-memory storage for unit testing.
type MockStockRepository struct {
	mu           sync.RWMutex
	warehouses   map[string]*domain.Warehouse
	stocks       map[string]*domain.WarehouseStock // key: warehouseID:productID or stockID
	reservations map[string]*domain.StockReservation
	mutations    map[string][]*domain.StockMutation
}

func NewMockStockRepository() *MockStockRepository {
	return &MockStockRepository{
		warehouses:   make(map[string]*domain.Warehouse),
		stocks:       make(map[string]*domain.WarehouseStock),
		reservations: make(map[string]*domain.StockReservation),
		mutations:    make(map[string][]*domain.StockMutation),
	}
}

func (m *MockStockRepository) FindWarehouseByID(ctx context.Context, id string) (*domain.Warehouse, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	w, ok := m.warehouses[id]
	if !ok {
		return nil, domain.ErrWarehouseNotFound
	}
	return w, nil
}

func (m *MockStockRepository) FindWarehouseByTerritoryID(ctx context.Context, territoryID string) (*domain.Warehouse, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	for _, w := range m.warehouses {
		if w.TerritoryID == territoryID {
			return w, nil
		}
	}
	return nil, domain.ErrWarehouseNotFound
}

func (m *MockStockRepository) GetStock(ctx context.Context, warehouseID, productID string) (*domain.WarehouseStock, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	key := warehouseID + ":" + productID
	s, ok := m.stocks[key]
	if !ok {
		return nil, domain.ErrStockNotFound
	}
	return s, nil
}

func (m *MockStockRepository) GetStockByID(ctx context.Context, warehouseStockID string) (*domain.WarehouseStock, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	for _, s := range m.stocks {
		if s.ID == warehouseStockID {
			return s, nil
		}
	}
	return nil, domain.ErrStockNotFound
}

func (m *MockStockRepository) GetActiveReservedQty(ctx context.Context, warehouseStockID string) (float64, error) {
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

func (m *MockStockRepository) CreateReservation(ctx context.Context, res *domain.StockReservation) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.reservations[res.ID] = res
	return nil
}

func (m *MockStockRepository) FindReservationsByOrderID(ctx context.Context, orderID string) ([]*domain.StockReservation, error) {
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

func (m *MockStockRepository) ReleaseReservationsByOrderID(_ context.Context, orderID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, reservation := range m.reservations {
		if reservation.OrderID == orderID && reservation.Status == domain.ReservationStatusReserved {
			_ = reservation.Release(time.Now().UTC())
		}
	}
	return nil
}

func (m *MockStockRepository) UpdateReservationStatus(ctx context.Context, id string, status domain.ReservationStatus) error {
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

func (m *MockStockRepository) ConfirmReservationAndDeductStock(ctx context.Context, res *domain.StockReservation, mutation *domain.StockMutation) error {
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

func (m *MockStockRepository) ListWarehouseStocks(ctx context.Context, warehouseID string) ([]*domain.WarehouseStock, error) {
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

func (m *MockStockRepository) ListMutations(ctx context.Context, warehouseStockID string) ([]*domain.StockMutation, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.mutations[warehouseStockID], nil
}

// ---------------------- UNIT TESTS (AAA Pattern) ----------------------

func setupInventory() (*MockStockRepository, *MockLockManager) {
	repo := NewMockStockRepository()
	lockMgr := NewMockLockManager()

	w, _ := domain.NewWarehouse("wh-1", "Gudang Bandung", "terr-1")
	repo.warehouses[w.ID] = w

	s1, _ := domain.NewWarehouseStock("stock-1", "wh-1", "prod-minyak", 100)
	s2, _ := domain.NewWarehouseStock("stock-2", "wh-1", "prod-beras", 50)
	repo.stocks["wh-1:prod-minyak"] = s1
	repo.stocks["wh-1:prod-beras"] = s2

	return repo, lockMgr
}

func TestReserveStock_Success(t *testing.T) {
	// Arrange
	repo, lockMgr := setupInventory()
	useCase := application.NewReserveStockUseCase(repo, lockMgr)

	input := application.ReserveStockInput{
		OrderID:     "01HZY3K9P2XR8YW3N5G9E7U6Q1",
		WarehouseID: "wh-1",
		Items: []application.StockItemInput{
			{ProductID: "prod-minyak", Qty: 10},
			{ProductID: "prod-beras", Qty: 5},
		},
		TTLSeconds: 300,
	}

	// Act
	out, err := useCase.Execute(context.Background(), input)

	// Assert
	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}
	if !out.Success {
		t.Fatalf("expected success, got reason: %s", out.Reason)
	}

	reservations, _ := repo.FindReservationsByOrderID(context.Background(), input.OrderID)
	if len(reservations) != 2 {
		t.Fatalf("expected 2 reservations, got %d", len(reservations))
	}
	for _, res := range reservations {
		if res.Status != domain.ReservationStatusReserved {
			t.Errorf("expected status reserved, got %s", res.Status)
		}
	}

	// Check available stock
	stockMinyak, _ := repo.GetStock(context.Background(), "wh-1", "prod-minyak")
	activeReserved, _ := repo.GetActiveReservedQty(context.Background(), stockMinyak.ID)
	if stockMinyak.CurrentStock != 100 {
		t.Errorf("current stock should still be 100, got %v", stockMinyak.CurrentStock)
	}
	if activeReserved != 10 {
		t.Errorf("active reserved should be 10, got %v", activeReserved)
	}
	if stockMinyak.AvailableStock(activeReserved) != 90 {
		t.Errorf("available stock should be 90, got %v", stockMinyak.AvailableStock(activeReserved))
	}
}

func TestReserveStock_InsufficientStock(t *testing.T) {
	// Arrange
	repo, lockMgr := setupInventory()
	useCase := application.NewReserveStockUseCase(repo, lockMgr)

	input := application.ReserveStockInput{
		OrderID:     "01HZY3K9P2XR8YW3N5G9E7U6Q2",
		WarehouseID: "wh-1",
		Items: []application.StockItemInput{
			{ProductID: "prod-minyak", Qty: 150}, // exceeds current stock 100
		},
		TTLSeconds: 300,
	}

	// Act
	out, err := useCase.Execute(context.Background(), input)

	// Assert
	if !errors.Is(err, domain.ErrInsufficientStock) {
		t.Fatalf("expected ErrInsufficientStock, got %v", err)
	}
	if out.Success {
		t.Fatal("expected failure, got success")
	}

	reservations, _ := repo.FindReservationsByOrderID(context.Background(), input.OrderID)
	if len(reservations) != 0 {
		t.Fatalf("expected 0 reservations stored, got %d", len(reservations))
	}
}

type recordStockLocks struct {
	acquired []string
	released []string
}

func (m *recordStockLocks) AcquireLock(_ context.Context, key string, _ time.Duration) (func(), error) {
	if slices.Contains(m.acquired, key) && !slices.Contains(m.released, key) {
		return nil, domain.ErrLockAcquisitionFailed
	}
	m.acquired = append(m.acquired, key)
	return func() { m.released = append(m.released, key) }, nil
}

func TestReserveStock_DuplicateProducts(t *testing.T) {
	const productID = "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44"
	const orderID = "01HZY3K9P2XR8YW3N5G9E7U6Q1"
	expectedLocks := []string{"lock:stock:wh-1:" + productID, "lock:stock:wh-1:prod-beras"}

	for _, tt := range []struct {
		name      string
		secondQty float64
		uppercase bool
		wantError error
	}{
		{name: "reserve the combined quantity once", secondQty: 40},
		{name: "combine alternate UUID casing", secondQty: 40, uppercase: true},
		{name: "reject when combined quantity exceeds stock", secondQty: 41, wantError: domain.ErrInsufficientStock},
		{name: "reject invalid lines before acquiring locks", secondQty: -1, wantError: domain.ErrInvalidReservationQty},
	} {
		t.Run(tt.name, func(t *testing.T) {
			ctx := context.Background()
			repo, _ := setupInventory()
			stock, err := domain.NewWarehouseStock("stock-duplicate-test", "wh-1", productID, 100)
			if err != nil {
				t.Fatal(err)
			}
			repo.stocks["wh-1:"+productID] = stock
			secondProductID := productID
			if tt.uppercase {
				secondProductID = strings.ToUpper(productID)
			}

			locks := &recordStockLocks{}
			out, err := application.NewReserveStockUseCase(repo, locks).Execute(ctx, application.ReserveStockInput{
				OrderID:     orderID,
				WarehouseID: "wh-1",
				Items: []application.StockItemInput{
					{ProductID: "prod-beras", Qty: 5},
					{ProductID: productID, Qty: 60},
					{ProductID: secondProductID, Qty: tt.secondQty},
				},
			})
			if !errors.Is(err, tt.wantError) || out.Success != (tt.wantError == nil) {
				t.Fatalf("got output %+v and error %v, want error %v", out, err, tt.wantError)
			}

			wantLocks := expectedLocks
			if tt.wantError == domain.ErrInvalidReservationQty {
				wantLocks = nil
			}
			if !slices.Equal(locks.acquired, wantLocks) || !slices.Equal(locks.released, wantLocks) {
				t.Fatalf("got acquired %v and released %v, want %v for both", locks.acquired, locks.released, wantLocks)
			}

			reservations, err := repo.FindReservationsByOrderID(ctx, orderID)
			if err != nil {
				t.Fatal(err)
			}
			if tt.wantError != nil {
				if len(reservations) != 0 {
					t.Fatalf("expected no reservations after rejection, got %d", len(reservations))
				}
				return
			}
			if len(reservations) != 2 {
				t.Fatalf("expected one reservation per SKU, got %d", len(reservations))
			}
			quantities := make(map[string]float64, len(reservations))
			for _, reservation := range reservations {
				quantities[reservation.WarehouseStockID] = reservation.QtyReserved
			}
			if quantities[stock.ID] != 100 || quantities["stock-2"] != 5 {
				t.Fatalf("unexpected reserved quantities %v", quantities)
			}
		})
	}
}

func TestConfirmStock_Success(t *testing.T) {
	// Arrange
	repo, lockMgr := setupInventory()
	reserveUC := application.NewReserveStockUseCase(repo, lockMgr)
	confirmUC := application.NewConfirmStockUseCase(repo, lockMgr)

	orderID := "01HZY3K9P2XR8YW3N5G9E7U6Q3"
	_, err := reserveUC.Execute(context.Background(), application.ReserveStockInput{
		OrderID:     orderID,
		WarehouseID: "wh-1",
		Items: []application.StockItemInput{
			{ProductID: "prod-minyak", Qty: 20},
		},
		TTLSeconds: 300,
	})
	if err != nil {
		t.Fatalf("reservation failed: %v", err)
	}

	// Act
	out, err := confirmUC.Execute(context.Background(), application.ConfirmStockInput{OrderID: orderID})

	// Assert
	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}
	if !out.Success {
		t.Fatalf("expected success, got %s", out.Reason)
	}

	stock, _ := repo.GetStock(context.Background(), "wh-1", "prod-minyak")
	if stock.CurrentStock != 80 {
		t.Fatalf("expected physical stock to be deducted to 80, got %v", stock.CurrentStock)
	}

	mutations, _ := repo.ListMutations(context.Background(), stock.ID)
	if len(mutations) != 1 {
		t.Fatalf("expected 1 stock mutation, got %d", len(mutations))
	}
	if mutations[0].Type != domain.MutationTypeOut {
		t.Errorf("expected mutation type 'out', got %s", mutations[0].Type)
	}
	if mutations[0].Qty != 20 {
		t.Errorf("expected mutation qty 20, got %v", mutations[0].Qty)
	}
	if mutations[0].ReferenceOrderID == nil || *mutations[0].ReferenceOrderID != orderID {
		t.Errorf("expected mutation ref order ID %s, got %v", orderID, mutations[0].ReferenceOrderID)
	}
}

func TestConfirmStock_ExpiredReservation(t *testing.T) {
	// Arrange
	repo, lockMgr := setupInventory()
	confirmUC := application.NewConfirmStockUseCase(repo, lockMgr)

	orderID := "01HZY3K9P2XR8YW3N5G9E7U6Q4"
	stock, _ := repo.GetStock(context.Background(), "wh-1", "prod-minyak")

	// Manually inject an already expired reservation
	pastTime := time.Now().UTC().Add(-10 * time.Minute)
	res := &domain.StockReservation{
		ID:               "res-expired-1",
		WarehouseStockID: stock.ID,
		OrderID:          orderID,
		QtyReserved:      15,
		Status:           domain.ReservationStatusReserved,
		ExpiresAt:        pastTime,
		CreatedAt:        pastTime.Add(-15 * time.Minute),
		UpdatedAt:        pastTime.Add(-15 * time.Minute),
	}
	_ = repo.CreateReservation(context.Background(), res)

	// Act
	out, err := confirmUC.Execute(context.Background(), application.ConfirmStockInput{OrderID: orderID})

	// Assert
	if !errors.Is(err, domain.ErrReservationExpired) {
		t.Fatalf("expected ErrReservationExpired, got %v", err)
	}
	if out.Success {
		t.Fatal("expected failure for expired reservation")
	}

	// Physical stock must remain UNCHANGED
	if stock.CurrentStock != 100 {
		t.Errorf("physical stock must NOT be deducted for expired reservation, got %v", stock.CurrentStock)
	}
}

func TestReleaseStock_Success(t *testing.T) {
	// Arrange
	repo, lockMgr := setupInventory()
	reserveUC := application.NewReserveStockUseCase(repo, lockMgr)
	releaseUC := application.NewReleaseStockUseCase(repo)

	orderID := "01HZY3K9P2XR8YW3N5G9E7U6Q5"
	_, _ = reserveUC.Execute(context.Background(), application.ReserveStockInput{
		OrderID:     orderID,
		WarehouseID: "wh-1",
		Items: []application.StockItemInput{
			{ProductID: "prod-minyak", Qty: 25},
		},
		TTLSeconds: 300,
	})

	// Act
	out, err := releaseUC.Execute(context.Background(), application.ReleaseStockInput{OrderID: orderID, Reason: "order_cancelled"})

	// Assert
	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}
	if !out.Success {
		t.Fatal("expected success")
	}

	reservations, _ := repo.FindReservationsByOrderID(context.Background(), orderID)
	if len(reservations) != 1 || reservations[0].Status != domain.ReservationStatusReleased {
		t.Fatalf("expected reservation status to be released, got %s", reservations[0].Status)
	}

	// Available stock should be fully restored to 100
	stock, _ := repo.GetStock(context.Background(), "wh-1", "prod-minyak")
	activeReserved, _ := repo.GetActiveReservedQty(context.Background(), stock.ID)
	if stock.AvailableStock(activeReserved) != 100 {
		t.Fatalf("expected available stock to be 100, got %v", stock.AvailableStock(activeReserved))
	}
}

func TestReservationRetryAfterCompensation(t *testing.T) {
	ctx := context.Background()
	repo, locks := setupInventory()
	reserve := application.NewReserveStockUseCase(repo, locks)
	release := application.NewReleaseStockUseCase(repo)
	confirm := application.NewConfirmStockUseCase(repo, locks)
	input := application.ReserveStockInput{
		OrderID:     "order-retry",
		WarehouseID: "wh-1",
		Items:       []application.StockItemInput{{ProductID: "prod-minyak", Qty: 10}},
	}

	if _, err := reserve.Execute(ctx, input); err != nil {
		t.Fatal(err)
	}
	if _, err := reserve.Execute(ctx, input); err != nil {
		t.Fatalf("reserve retry after a lost response: %v", err)
	}
	for range 2 {
		if _, err := release.Execute(ctx, application.ReleaseStockInput{OrderID: input.OrderID}); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := reserve.Execute(ctx, input); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if _, err := confirm.Execute(ctx, application.ConfirmStockInput{OrderID: input.OrderID}); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := release.Execute(ctx, application.ReleaseStockInput{OrderID: input.OrderID}); err != nil {
		t.Fatal(err)
	}

	stock, _ := repo.GetStock(ctx, "wh-1", "prod-minyak")
	if stock.CurrentStock != 90 {
		t.Fatalf("physical stock after one confirmed reservation = %v, want 90", stock.CurrentStock)
	}
	reservations, _ := repo.FindReservationsByOrderID(ctx, input.OrderID)
	counts := make(map[domain.ReservationStatus]int)
	for _, reservation := range reservations {
		counts[reservation.Status]++
	}
	if len(reservations) != 2 || counts[domain.ReservationStatusReleased] != 1 || counts[domain.ReservationStatusConfirmed] != 1 {
		t.Fatalf("unexpected reservation statuses: %v", counts)
	}
}

func TestConcurrentReservation_AtomicLockGuard(t *testing.T) {
	// Arrange: Stock is only 15. Two sales reps concurrently try to reserve 10 units each.
	// Only ONE rep should succeed; the other must receive ErrInsufficientStock.
	repo, lockMgr := setupInventory()
	// Set stock of prod-beras to 15
	stockBeras, _ := repo.GetStock(context.Background(), "wh-1", "prod-beras")
	stockBeras.CurrentStock = 15

	useCase := application.NewReserveStockUseCase(repo, lockMgr)

	var wg sync.WaitGroup
	results := make([]error, 2)

	wg.Add(2)
	go func() {
		defer wg.Done()
		_, err := useCase.Execute(context.Background(), application.ReserveStockInput{
			OrderID:     "order-rep-1",
			WarehouseID: "wh-1",
			Items:       []application.StockItemInput{{ProductID: "prod-beras", Qty: 10}},
			TTLSeconds:  300,
		})
		results[0] = err
	}()

	go func() {
		defer wg.Done()
		_, err := useCase.Execute(context.Background(), application.ReserveStockInput{
			OrderID:     "order-rep-2",
			WarehouseID: "wh-1",
			Items:       []application.StockItemInput{{ProductID: "prod-beras", Qty: 10}},
			TTLSeconds:  300,
		})
		results[1] = err
	}()

	wg.Wait()

	// Assert: Exactly one must succeed and one must fail with ErrInsufficientStock
	successCount := 0
	insufficientCount := 0
	for _, res := range results {
		if res == nil {
			successCount++
		} else if errors.Is(res, domain.ErrInsufficientStock) {
			insufficientCount++
		}
	}

	if successCount != 1 || insufficientCount != 1 {
		t.Fatalf("expected exactly 1 success and 1 insufficient_stock, got %d successes and %d insufficient errors (%v, %v)",
			successCount, insufficientCount, results[0], results[1])
	}
}
