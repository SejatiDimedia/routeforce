package application_test

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type mockConflictRepoForSync struct {
	mu        sync.Mutex
	conflicts []*domain.SyncConflictLog
}

func TestSyncBatch_CreditRiskFailureLeavesOrderUnsynced(t *testing.T) {
	orderRepo := newInMemoryOrderRepo()
	store, _ := domain.NewStore("store-1", "territory-1", "Test Store", "Test Address", -6.9, 107.6, 50000000)
	uc := application.NewSyncBatchUseCase(newInMemoryVisitRepo(), orderRepo, &MockStoreRepoForOrder{store: store}, &MockPriceProvider{}, &mockConflictRepoForSync{}).
		WithAI(&MockCreditRiskEvaluator{EvaluateFunc: func(context.Context, string, float64) (*domain.CreditRiskAssessment, error) {
			return nil, errors.New("service unavailable")
		}})
	orderID := "01HZY3K9P2XR8YW3N5G9E7U6Q1"
	result, err := uc.Execute(context.Background(), application.SyncBatchInput{
		DeviceID: "device-1",
		Orders: []application.SyncOrderRecord{{
			LocalID: orderID, StoreID: store.ID, CreatedAtClient: time.Now(),
			Items: []application.SyncOrderItem{{ProductID: "product-1", Qty: 1}},
		}},
	})
	if !errors.Is(err, application.ErrCreditRiskUnavailable) || result != nil {
		t.Fatalf("expected retryable credit risk error, got result=%+v err=%v", result, err)
	}
	if len(orderRepo.orders) != 0 || len(orderRepo.outboxEvents) != 0 {
		t.Fatalf("credit risk failure saved order or event: orders=%d events=%d", len(orderRepo.orders), len(orderRepo.outboxEvents))
	}
}

func TestSyncBatch_InventoryFailureLeavesOrderUnsynced(t *testing.T) {
	orderRepo := newInMemoryOrderRepo()
	store, _ := domain.NewStore("store-1", "territory-1", "Test Store", "Test Address", -6.9, 107.6, 50000000)
	uc := application.NewSyncBatchUseCase(newInMemoryVisitRepo(), orderRepo, &MockStoreRepoForOrder{store: store}, &MockPriceProvider{}, &mockConflictRepoForSync{}).
		WithInventory(&MockWarehouseRepoForOrder{warehouseID: "warehouse-1"}, &MockInventoryServiceClient{
			ReserveFunc: func(context.Context, string, string, []domain.InventoryStockItem, int) (bool, string, error) {
				return false, "", errors.New("service unavailable")
			},
		})
	result, err := uc.Execute(context.Background(), application.SyncBatchInput{
		DeviceID: "device-1",
		Orders: []application.SyncOrderRecord{{
			LocalID: "01HZY3K9P2XR8YW3N5G9E7U6Q1", StoreID: store.ID, CreatedAtClient: time.Now(),
			Items: []application.SyncOrderItem{{ProductID: "product-1", Qty: 1}},
		}},
	})
	if !errors.Is(err, application.ErrInventoryUnavailable) || result != nil {
		t.Fatalf("expected retryable inventory error, got result=%+v err=%v", result, err)
	}
	if len(orderRepo.orders) != 0 || len(orderRepo.outboxEvents) != 0 {
		t.Fatalf("inventory failure saved order or event: orders=%d events=%d", len(orderRepo.orders), len(orderRepo.outboxEvents))
	}
}

func (m *mockConflictRepoForSync) Save(ctx context.Context, c *domain.SyncConflictLog) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.conflicts = append(m.conflicts, c)
	return nil
}

func (m *mockConflictRepoForSync) FindByDeviceID(ctx context.Context, deviceID string) ([]*domain.SyncConflictLog, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var res []*domain.SyncConflictLog
	for _, c := range m.conflicts {
		if c.DeviceID == deviceID {
			res = append(res, c)
		}
	}
	return res, nil
}

type inMemoryVisitRepo struct {
	visits map[string]*domain.Visit
}

func newInMemoryVisitRepo() *inMemoryVisitRepo {
	return &inMemoryVisitRepo{visits: make(map[string]*domain.Visit)}
}

func (r *inMemoryVisitRepo) Save(ctx context.Context, visit *domain.Visit) error {
	r.visits[visit.ID] = visit
	return nil
}

func (r *inMemoryVisitRepo) FindByID(ctx context.Context, id string) (*domain.Visit, error) {
	v, ok := r.visits[id]
	if !ok {
		return nil, domain.ErrVisitNotFound
	}
	return v, nil
}

func (r *inMemoryVisitRepo) FindBySalesRepAndDate(ctx context.Context, salesRepID string, date time.Time) ([]*domain.Visit, error) {
	return nil, nil
}

func (r *inMemoryVisitRepo) FindActiveBySalesRep(ctx context.Context, salesRepID string) (*domain.Visit, error) {
	return nil, nil
}

type inMemoryOrderRepo struct {
	orders       map[string]*domain.Order
	outboxEvents map[string]*domain.OutboxEvent
}

func newInMemoryOrderRepo() *inMemoryOrderRepo {
	return &inMemoryOrderRepo{
		orders:       make(map[string]*domain.Order),
		outboxEvents: make(map[string]*domain.OutboxEvent),
	}
}

func (r *inMemoryOrderRepo) Save(ctx context.Context, order *domain.Order) error {
	r.orders[order.ID] = order
	return nil
}

func (r *inMemoryOrderRepo) SaveWithOutbox(ctx context.Context, order *domain.Order, event *domain.OutboxEvent) error {
	r.orders[order.ID] = order
	if event != nil {
		r.outboxEvents[event.AggregateID] = event
	}
	return nil
}

func (r *inMemoryOrderRepo) CreateWithOutbox(ctx context.Context, order *domain.Order, event *domain.OutboxEvent, beforeCommit, compensate func(context.Context) error) error {
	if r.orders[order.ID] != nil {
		return domain.ErrOrderAlreadyExists
	}
	if beforeCommit != nil {
		if err := beforeCommit(ctx); err != nil {
			_ = compensate(context.WithoutCancel(ctx))
			return err
		}
	}
	return r.SaveWithOutbox(ctx, order, event)
}

func (r *inMemoryOrderRepo) FindByID(ctx context.Context, id string) (*domain.Order, error) {
	o, ok := r.orders[id]
	if !ok {
		return nil, domain.ErrOrderNotFound
	}
	return o, nil
}

func (r *inMemoryOrderRepo) FindAll(ctx context.Context, filter domain.OrderFilter) ([]*domain.Order, error) {
	var res []*domain.Order
	for _, o := range r.orders {
		res = append(res, o)
	}
	return res, nil
}

func (r *inMemoryOrderRepo) Update(ctx context.Context, order *domain.Order) error {
	r.orders[order.ID] = order
	return nil
}

func TestSyncBatch_HappyPath(t *testing.T) {
	// Arrange
	visitRepo := newInMemoryVisitRepo()
	orderRepo := newInMemoryOrderRepo()
	store, _ := domain.NewStore("store-1", "terr-1", "Toko Makmur", "Jl. Asia Afrika", -6.9, 107.6, 50000000)
	storeRepo := &MockStoreRepoForOrder{store: store}
	priceProvider := &MockPriceProvider{}
	conflictRepo := &mockConflictRepoForSync{}
	warehouseRepo := &MockWarehouseRepoForOrder{warehouseID: "wh-1"}
	invClient := &MockInventoryServiceClient{}

	uc := application.NewSyncBatchUseCase(visitRepo, orderRepo, storeRepo, priceProvider, conflictRepo).
		WithInventory(warehouseRepo, invClient)

	input := application.SyncBatchInput{
		DeviceID:   "device-42",
		SalesRepID: "rep-1",
		Visits: []application.SyncVisitItem{
			{
				LocalID:         "01HZY3K8N9QXR7VW2M4F8D6T5P",
				StoreID:         "store-1",
				CheckinAtClient: time.Now().UTC(),
				CheckinLat:      -6.914,
				CheckinLng:      107.609,
			},
		},
		Orders: []application.SyncOrderRecord{
			{
				LocalID:         "01HZY3K9P2XR8YW3N5G9E7U6Q1",
				StoreID:         "store-1",
				CreatedAtClient: time.Now().UTC(),
				Items: []application.SyncOrderItem{
					{ProductID: "prod-1", Qty: 5},
				},
			},
		},
	}

	// Act
	output, err := uc.Execute(context.Background(), input)

	// Assert
	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}
	if output.HasConflicts {
		t.Fatalf("expected no conflicts, got %v", output.Conflicts)
	}
	if len(output.SyncedVisits) != 1 || output.SyncedVisits[0].ServerStatus != "recorded" {
		t.Errorf("expected 1 synced visit with 'recorded', got %v", output.SyncedVisits)
	}
	if len(output.SyncedOrders) != 1 || output.SyncedOrders[0].ServerStatus != "confirmed" {
		t.Errorf("expected 1 synced order with 'confirmed', got %v", output.SyncedOrders)
	}

	// Verify visit & order persisted
	savedVisit, err := visitRepo.FindByID(context.Background(), "01HZY3K8N9QXR7VW2M4F8D6T5P")
	if err != nil || savedVisit == nil {
		t.Errorf("expected visit saved in repo, got err %v", err)
	}
	savedOrder, err := orderRepo.FindByID(context.Background(), "01HZY3K9P2XR8YW3N5G9E7U6Q1")
	if err != nil || savedOrder == nil {
		t.Errorf("expected order saved in repo, got err %v", err)
	}
	if orderRepo.outboxEvents["01HZY3K9P2XR8YW3N5G9E7U6Q1"] == nil {
		t.Errorf("expected outbox event saved for synced order")
	}
}

func TestSyncBatch_Idempotency(t *testing.T) {
	// Arrange
	visitRepo := newInMemoryVisitRepo()
	orderRepo := newInMemoryOrderRepo()
	store, _ := domain.NewStore("store-1", "terr-1", "Toko Makmur", "Jl. Asia Afrika", -6.9, 107.6, 50000000)
	storeRepo := &MockStoreRepoForOrder{store: store}
	priceProvider := &MockPriceProvider{}
	conflictRepo := &mockConflictRepoForSync{}
	warehouseRepo := &MockWarehouseRepoForOrder{warehouseID: "wh-1"}
	invClient := &MockInventoryServiceClient{}

	uc := application.NewSyncBatchUseCase(visitRepo, orderRepo, storeRepo, priceProvider, conflictRepo).
		WithInventory(warehouseRepo, invClient)

	input := application.SyncBatchInput{
		DeviceID:   "device-42",
		SalesRepID: "rep-1",
		Visits: []application.SyncVisitItem{
			{
				LocalID:         "01HZY3K8N9QXR7VW2M4F8D6T5P",
				StoreID:         "store-1",
				CheckinAtClient: time.Now().UTC(),
				CheckinLat:      -6.914,
				CheckinLng:      107.609,
			},
		},
		Orders: []application.SyncOrderRecord{
			{
				LocalID:         "01HZY3K9P2XR8YW3N5G9E7U6Q1",
				StoreID:         "store-1",
				CreatedAtClient: time.Now().UTC(),
				Items: []application.SyncOrderItem{
					{ProductID: "prod-1", Qty: 2},
				},
			},
		},
	}

	// Act 1: Initial Sync
	out1, err1 := uc.Execute(context.Background(), input)
	if err1 != nil || out1.HasConflicts {
		t.Fatalf("first sync failed: %v", err1)
	}

	// Act 2: Re-send same batch (simulating client retry after network glitch)
	out2, err2 := uc.Execute(context.Background(), input)

	// Assert
	if err2 != nil {
		t.Fatalf("retry sync expected nil error, got %v", err2)
	}
	if out2.HasConflicts {
		t.Fatalf("retry sync should not have conflicts, got %v", out2.Conflicts)
	}
	if len(out2.SyncedVisits) != 1 || out2.SyncedVisits[0].ServerStatus != "recorded" {
		t.Errorf("expected idempotent visit response, got %v", out2.SyncedVisits)
	}
	if len(out2.SyncedOrders) != 1 || out2.SyncedOrders[0].ServerStatus != "confirmed" {
		t.Errorf("expected idempotent order response, got %v", out2.SyncedOrders)
	}
	// Verify no conflicts logged
	if len(conflictRepo.conflicts) != 0 {
		t.Errorf("expected 0 conflict logs for idempotent retry, got %d", len(conflictRepo.conflicts))
	}
}

func TestSyncBatch_InsufficientStockConflict(t *testing.T) {
	// Arrange
	visitRepo := newInMemoryVisitRepo()
	orderRepo := newInMemoryOrderRepo()
	store, _ := domain.NewStore("store-1", "terr-1", "Toko Makmur", "Jl. Asia Afrika", -6.9, 107.6, 50000000)
	storeRepo := &MockStoreRepoForOrder{store: store}
	priceProvider := &MockPriceProvider{}
	conflictRepo := &mockConflictRepoForSync{}
	warehouseRepo := &MockWarehouseRepoForOrder{warehouseID: "wh-1"}

	// Inventory client returns insufficient stock
	invClient := &MockInventoryServiceClient{
		ReserveFunc: func(ctx context.Context, orderID, warehouseID string, items []domain.InventoryStockItem, ttlSeconds int) (bool, string, error) {
			return false, "insufficient_stock", nil
		},
	}

	uc := application.NewSyncBatchUseCase(visitRepo, orderRepo, storeRepo, priceProvider, conflictRepo).
		WithInventory(warehouseRepo, invClient)

	input := application.SyncBatchInput{
		DeviceID:   "device-42",
		SalesRepID: "rep-1",
		Visits: []application.SyncVisitItem{
			{
				LocalID:         "01HZY3K8N9QXR7VW2M4F8D6T5P",
				StoreID:         "store-1",
				CheckinAtClient: time.Now().UTC(),
				CheckinLat:      -6.914,
				CheckinLng:      107.609,
			},
		},
		Orders: []application.SyncOrderRecord{
			{
				LocalID:         "01HZY3K9P2XR8YW3N5G9E7U6Q1",
				StoreID:         "store-1",
				CreatedAtClient: time.Now().UTC(),
				Items: []application.SyncOrderItem{
					{ProductID: "prod-1", Qty: 999},
				},
			},
		},
	}

	// Act
	output, err := uc.Execute(context.Background(), input)

	// Assert
	if err != nil {
		t.Fatalf("expected nil error (batch processes with multi-status), got %v", err)
	}
	if !output.HasConflicts {
		t.Fatal("expected output.HasConflicts to be true")
	}
	// Visit should still succeed!
	if len(output.SyncedVisits) != 1 || output.SyncedVisits[0].ServerStatus != "recorded" {
		t.Errorf("visit should succeed even when order has stock conflict, got %v", output.SyncedVisits)
	}
	// Order should not be in SyncedOrders
	if len(output.SyncedOrders) != 0 {
		t.Errorf("failed order should not be in synced_orders, got %v", output.SyncedOrders)
	}
	// Order should be in Conflicts
	if len(output.Conflicts) != 1 {
		t.Fatalf("expected 1 conflict, got %d", len(output.Conflicts))
	}
	if output.Conflicts[0].LocalID != "01HZY3K9P2XR8YW3N5G9E7U6Q1" {
		t.Errorf("expected conflict local_id 01HZY3K9P2XR8YW3N5G9E7U6Q1, got %s", output.Conflicts[0].LocalID)
	}
	if output.Conflicts[0].Reason != "insufficient_stock" {
		t.Errorf("expected reason 'insufficient_stock', got %s", output.Conflicts[0].Reason)
	}
	if !output.Conflicts[0].ResolutionRequired {
		t.Errorf("expected resolution_required true")
	}

	// Check conflict repo
	if len(conflictRepo.conflicts) != 1 {
		t.Errorf("expected 1 conflict logged in repository, got %d", len(conflictRepo.conflicts))
	}
	if conflictRepo.conflicts[0].ConflictType != domain.ConflictTypeStockMismatch {
		t.Errorf("expected conflict type stock_mismatch, got %s", conflictRepo.conflicts[0].ConflictType)
	}
}

func TestSyncBatch_EmptyDeviceID(t *testing.T) {
	uc := application.NewSyncBatchUseCase(nil, nil, nil, nil, nil)
	_, err := uc.Execute(context.Background(), application.SyncBatchInput{
		DeviceID: "",
	})
	if err != application.ErrEmptyDeviceID {
		t.Fatalf("expected ErrEmptyDeviceID, got %v", err)
	}
}

func TestSyncBatch_VisitWithCheckout(t *testing.T) {
	visitRepo := newInMemoryVisitRepo()
	store, _ := domain.NewStore("store-1", "terr-1", "Toko Test", "Jl. Test", -6.9, 107.6, 50000000)
	storeRepo := &MockStoreRepoForOrder{store: store}
	conflictRepo := &mockConflictRepoForSync{}

	uc := application.NewSyncBatchUseCase(visitRepo, nil, storeRepo, nil, conflictRepo)

	checkin := time.Now().Add(-30 * time.Minute).UTC()
	checkout := time.Now().UTC()

	input := application.SyncBatchInput{
		DeviceID:   "device-1",
		SalesRepID: "rep-1",
		Visits: []application.SyncVisitItem{
			{
				LocalID:          "visit-1",
				StoreID:          "store-1",
				CheckinAtClient:  checkin,
				CheckinLat:       -6.9,
				CheckinLng:       107.6,
				CheckoutAtClient: &checkout,
			},
		},
	}

	out, err := uc.Execute(context.Background(), input)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if len(out.SyncedVisits) != 1 || out.SyncedVisits[0].ServerStatus != "recorded" {
		t.Fatalf("expected synced visit recorded, got %+v", out.SyncedVisits)
	}

	savedVisit := visitRepo.visits["visit-1"]
	if savedVisit == nil {
		t.Fatalf("expected visit-1 to be saved")
	}
	if savedVisit.CheckoutAtClient == nil {
		t.Fatalf("expected CheckoutAtClient to be set on saved visit")
	}

	// Now test updating checkout on already recorded visit
	laterCheckout := time.Now().Add(10 * time.Minute).UTC()
	inputUpdate := application.SyncBatchInput{
		DeviceID:   "device-1",
		SalesRepID: "rep-1",
		Visits: []application.SyncVisitItem{
			{
				LocalID:          "visit-1",
				StoreID:          "store-1",
				CheckinAtClient:  checkin,
				CheckinLat:       -6.9,
				CheckinLng:       107.6,
				CheckoutAtClient: &laterCheckout,
			},
		},
	}

	outUpdate, err := uc.Execute(context.Background(), inputUpdate)
	if err != nil {
		t.Fatalf("unexpected error on second sync: %v", err)
	}
	if len(outUpdate.SyncedVisits) != 1 {
		t.Fatalf("expected 1 synced visit on second sync, got %d", len(outUpdate.SyncedVisits))
	}
}
