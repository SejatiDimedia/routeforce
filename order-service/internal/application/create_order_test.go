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

// MockOrderRepository implements domain.OrderRepository in-memory for testing.
type MockOrderRepository struct {
	SaveFunc           func(ctx context.Context, order *domain.Order) error
	SaveWithOutboxFunc func(ctx context.Context, order *domain.Order, event *domain.OutboxEvent) error
	FindByIDFunc       func(ctx context.Context, id string) (*domain.Order, error)
	SavedOrder         *domain.Order
	SavedOutboxEvent   *domain.OutboxEvent
}

func (m *MockOrderRepository) Save(ctx context.Context, order *domain.Order) error {
	m.SavedOrder = order
	if m.SaveFunc != nil {
		return m.SaveFunc(ctx, order)
	}
	return nil
}

func (m *MockOrderRepository) SaveWithOutbox(ctx context.Context, order *domain.Order, event *domain.OutboxEvent) error {
	m.SavedOrder = order
	m.SavedOutboxEvent = event
	if m.SaveWithOutboxFunc != nil {
		return m.SaveWithOutboxFunc(ctx, order, event)
	}
	if m.SaveFunc != nil {
		return m.SaveFunc(ctx, order)
	}
	return nil
}

func (m *MockOrderRepository) CreateWithOutbox(ctx context.Context, order *domain.Order, event *domain.OutboxEvent, beforeCommit, compensate func(context.Context) error) error {
	if beforeCommit != nil {
		if err := beforeCommit(ctx); err != nil {
			if cleanupErr := compensate(context.WithoutCancel(ctx)); cleanupErr != nil {
				return errors.Join(err, cleanupErr)
			}
			return err
		}
	}
	err := m.SaveWithOutbox(ctx, order, event)
	if err != nil && compensate != nil {
		if cleanupErr := compensate(context.WithoutCancel(ctx)); cleanupErr != nil {
			return errors.Join(err, cleanupErr)
		}
	}
	return err
}

func (m *MockOrderRepository) FindByID(ctx context.Context, id string) (*domain.Order, error) {
	if m.FindByIDFunc != nil {
		return m.FindByIDFunc(ctx, id)
	}
	return nil, domain.ErrOrderNotFound
}

func (m *MockOrderRepository) FindAll(ctx context.Context, filter domain.OrderFilter) ([]*domain.Order, error) {
	if m.SavedOrder != nil {
		return []*domain.Order{m.SavedOrder}, nil
	}
	return []*domain.Order{}, nil
}

func (m *MockOrderRepository) Update(ctx context.Context, order *domain.Order) error {
	m.SavedOrder = order
	return nil
}

// MockPriceProvider implements domain.ProductPriceProvider in-memory for testing.
type MockPriceProvider struct {
	GetPriceFunc func(ctx context.Context, productID string) (float64, error)
}

func withTestInventory(uc *application.CreateOrderUseCase, storeID string) *application.CreateOrderUseCase {
	store, _ := domain.NewStore(storeID, "territory-1", "Test Store", "Test Address", -6.9, 107.6, 50000000)
	return uc.WithInventory(&MockStoreRepoForOrder{store: store}, &MockWarehouseRepoForOrder{warehouseID: "warehouse-1"}, &MockInventoryServiceClient{})
}

func (m *MockPriceProvider) GetPrice(ctx context.Context, productID string) (float64, error) {
	if m.GetPriceFunc != nil {
		return m.GetPriceFunc(ctx, productID)
	}
	return 38000.0, nil
}

// Test 1: Happy Path
func TestCreateOrder_Success(t *testing.T) {
	// Arrange
	mockRepo := &MockOrderRepository{}
	mockPrice := &MockPriceProvider{
		GetPriceFunc: func(ctx context.Context, productID string) (float64, error) {
			return 38000.0, nil
		},
	}
	uc := withTestInventory(application.NewCreateOrderUseCase(mockRepo, mockPrice), "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33")

	salesRepID := "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22"
	input := application.CreateOrderInput{
		StoreID:         "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
		SalesRepID:      &salesRepID,
		Channel:         "field_visit",
		CreatedAtClient: time.Now().UTC(),
		Items: []application.CreateOrderItemInput{
			{
				ProductID: "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44",
				Qty:       2,
				Notes:     "Promo diskon toko",
			},
		},
	}

	// Act
	result, err := uc.Execute(context.Background(), input)

	// Assert
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if result == nil {
		t.Fatal("expected result not to be nil")
	}
	if result.Status != "pending" {
		t.Errorf("expected status 'pending', got '%s'", result.Status)
	}
	if len(result.OrderID) != 26 {
		t.Errorf("expected 26-char ULID order ID, got '%s'", result.OrderID)
	}
	expectedTotal := 76000.0 // 2 * 38000.0
	if result.TotalAmount != expectedTotal {
		t.Errorf("expected total amount %.2f, got %.2f", expectedTotal, result.TotalAmount)
	}
	if mockRepo.SavedOrder == nil {
		t.Fatal("expected order to be persisted in repository")
	}
	if mockRepo.SavedOrder.ID != result.OrderID {
		t.Errorf("persisted order ID mismatch, expected %s got %s", result.OrderID, mockRepo.SavedOrder.ID)
	}
}

// Test 2: Negative Case - Empty Items
func TestCreateOrder_EmptyItems(t *testing.T) {
	// Arrange
	mockRepo := &MockOrderRepository{}
	uc := application.NewCreateOrderUseCase(mockRepo, nil)

	input := application.CreateOrderInput{
		StoreID: "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
		Channel: "field_visit",
		Items:   []application.CreateOrderItemInput{},
	}

	// Act
	result, err := uc.Execute(context.Background(), input)

	// Assert
	if err == nil {
		t.Fatal("expected error for empty items, got nil")
	}
	if !errors.Is(err, domain.ErrEmptyItems) {
		t.Errorf("expected ErrEmptyItems, got %v", err)
	}
	if result != nil {
		t.Errorf("expected nil result, got %v", result)
	}
}

// Test 3: Negative Case - Invalid Channel
func TestCreateOrder_InvalidChannel(t *testing.T) {
	// Arrange
	mockRepo := &MockOrderRepository{}
	uc := application.NewCreateOrderUseCase(mockRepo, nil)

	input := application.CreateOrderInput{
		StoreID: "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
		Channel: "unknown_channel",
		Items: []application.CreateOrderItemInput{
			{ProductID: "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44", Qty: 1},
		},
	}

	// Act
	result, err := uc.Execute(context.Background(), input)

	// Assert
	if err == nil {
		t.Fatal("expected error for invalid channel, got nil")
	}
	if !errors.Is(err, domain.ErrInvalidChannel) {
		t.Errorf("expected ErrInvalidChannel, got %v", err)
	}
	if result != nil {
		t.Errorf("expected nil result, got %v", result)
	}
}

// Test 4: Negative Case - Empty Store ID
func TestCreateOrder_EmptyStoreID(t *testing.T) {
	// Arrange
	mockRepo := &MockOrderRepository{}
	uc := application.NewCreateOrderUseCase(mockRepo, nil)

	input := application.CreateOrderInput{
		StoreID: "",
		Channel: "self_order",
		Items: []application.CreateOrderItemInput{
			{ProductID: "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44", Qty: 1},
		},
	}

	// Act
	_, err := uc.Execute(context.Background(), input)

	// Assert
	if err == nil {
		t.Fatal("expected error for empty store ID, got nil")
	}
	if !strings.Contains(err.Error(), domain.ErrEmptyStoreID.Error()) {
		t.Errorf("expected error containing ErrEmptyStoreID, got %v", err)
	}
}

// Test 5: Negative Case - Invalid Item Quantity
func TestCreateOrder_InvalidQuantity(t *testing.T) {
	// Arrange
	mockRepo := &MockOrderRepository{}
	mockPrice := &MockPriceProvider{}
	uc := application.NewCreateOrderUseCase(mockRepo, mockPrice)

	input := application.CreateOrderInput{
		StoreID: "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
		Channel: "self_order",
		Items: []application.CreateOrderItemInput{
			{ProductID: "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44", Qty: 0}, // invalid quantity
		},
	}

	// Act
	_, err := uc.Execute(context.Background(), input)

	// Assert
	if err == nil {
		t.Fatal("expected error for zero quantity, got nil")
	}
	if !strings.Contains(err.Error(), domain.ErrInvalidQuantity.Error()) {
		t.Errorf("expected error containing ErrInvalidQuantity, got %v", err)
	}
}

// Test 6: External Dependency Failure - Repository Error
func TestCreateOrder_RepositoryFailure(t *testing.T) {
	// Arrange
	dbErr := errors.New("database connection refused")
	mockRepo := &MockOrderRepository{
		SaveFunc: func(ctx context.Context, order *domain.Order) error {
			return dbErr
		},
	}
	mockPrice := &MockPriceProvider{}
	uc := withTestInventory(application.NewCreateOrderUseCase(mockRepo, mockPrice), "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33")

	input := application.CreateOrderInput{
		StoreID: "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
		Channel: "self_order",
		Items: []application.CreateOrderItemInput{
			{ProductID: "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44", Qty: 3},
		},
	}

	// Act
	result, err := uc.Execute(context.Background(), input)

	// Assert
	if err == nil {
		t.Fatal("expected repository failure error, got nil")
	}
	if !strings.Contains(err.Error(), dbErr.Error()) {
		t.Errorf("expected error containing '%s', got %v", dbErr.Error(), err)
	}
	if result != nil {
		t.Errorf("expected nil result on failure, got %v", result)
	}
}

// ----------------- PHASE 4 INVENTORY RESERVATION TESTS -----------------

type MockStoreRepoForOrder struct {
	store *domain.Store
}

func (m *MockStoreRepoForOrder) FindByID(ctx context.Context, id string) (*domain.Store, error) {
	if m.store != nil && m.store.ID == id {
		return m.store, nil
	}
	return nil, domain.ErrStoreNotFound
}
func (m *MockStoreRepoForOrder) FindBySalesRepID(ctx context.Context, salesRepID string) ([]*domain.Store, error) {
	return nil, nil
}
func (m *MockStoreRepoForOrder) FindAll(ctx context.Context) ([]*domain.Store, error) {
	if m.store != nil {
		return []*domain.Store{m.store}, nil
	}
	return nil, nil
}
func (m *MockStoreRepoForOrder) Save(ctx context.Context, store *domain.Store) error {
	return nil
}
func (m *MockStoreRepoForOrder) Delete(ctx context.Context, id string) (string, error) {
	return "deleted", nil
}

type MockWarehouseRepoForOrder struct {
	warehouseID string
}

func (m *MockWarehouseRepoForOrder) FindIDByTerritoryID(ctx context.Context, territoryID string) (string, error) {
	if m.warehouseID != "" {
		return m.warehouseID, nil
	}
	return "", domain.ErrWarehouseNotFound
}

func (m *MockWarehouseRepoForOrder) FindAll(ctx context.Context) ([]*domain.Warehouse, error) {
	return nil, nil
}

func (m *MockWarehouseRepoForOrder) FindByID(ctx context.Context, id string) (*domain.Warehouse, error) {
	return nil, nil
}

func (m *MockWarehouseRepoForOrder) ListWarehouseStocks(ctx context.Context, warehouseID string) ([]*domain.WarehouseStockItem, error) {
	return nil, nil
}

func (m *MockWarehouseRepoForOrder) AdjustStock(ctx context.Context, warehouseID, productID string, deltaQty float64, mutationType, notes string) (*domain.WarehouseStockItem, error) {
	return nil, nil
}

func (m *MockWarehouseRepoForOrder) EnsureProductStockEntries(ctx context.Context, productID string) error {
	return nil
}

type MockInventoryServiceClient struct {
	ReserveCalled bool
	ReleaseCalled bool
	ReserveFunc   func(ctx context.Context, orderID, warehouseID string, items []domain.InventoryStockItem, ttlSeconds int) (bool, string, error)
	ReleaseFunc   func(ctx context.Context, orderID, reason string) (bool, error)
}

func (m *MockInventoryServiceClient) ReserveStock(ctx context.Context, orderID, warehouseID string, items []domain.InventoryStockItem, ttlSeconds int) (bool, string, error) {
	m.ReserveCalled = true
	if m.ReserveFunc != nil {
		return m.ReserveFunc(ctx, orderID, warehouseID, items, ttlSeconds)
	}
	return true, "", nil
}

func (m *MockInventoryServiceClient) ConfirmStock(ctx context.Context, orderID string) (bool, string, error) {
	return true, "", nil
}

func (m *MockInventoryServiceClient) ReleaseStock(ctx context.Context, orderID, reason string) (bool, error) {
	m.ReleaseCalled = true
	if m.ReleaseFunc != nil {
		return m.ReleaseFunc(ctx, orderID, reason)
	}
	return true, nil
}

func TestCreateOrder_WithInventoryReservation_Success(t *testing.T) {
	// Arrange
	mockOrderRepo := &MockOrderRepository{}
	mockPrice := &MockPriceProvider{}
	store, _ := domain.NewStore("store-1", "terr-1", "Toko ABC", "Jl. ABC", -6.9, 107.6, 50000000)
	mockStoreRepo := &MockStoreRepoForOrder{store: store}
	mockWarehouseRepo := &MockWarehouseRepoForOrder{warehouseID: "wh-1"}
	mockInvClient := &MockInventoryServiceClient{}

	uc := application.NewCreateOrderUseCase(mockOrderRepo, mockPrice).
		WithInventory(mockStoreRepo, mockWarehouseRepo, mockInvClient)

	input := application.CreateOrderInput{
		StoreID: "store-1",
		Channel: "field_visit",
		Items: []application.CreateOrderItemInput{
			{ProductID: "prod-1", Qty: 5},
		},
	}

	// Act
	out, err := uc.Execute(context.Background(), input)

	// Assert
	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}
	if !mockInvClient.ReserveCalled {
		t.Fatal("expected inventory reservation to be called")
	}
	if mockInvClient.ReleaseCalled {
		t.Fatal("committed order must keep its reservation")
	}
	if out.Status != "pending" {
		t.Errorf("expected status 'pending' awaiting confirmation, got %s", out.Status)
	}
}

func TestCreateOrder_ReleasesReservationOnPersistenceFailure(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	persistErr := errors.New("order commit failed")
	repo := &MockOrderRepository{
		SaveWithOutboxFunc: func(context.Context, *domain.Order, *domain.OutboxEvent) error {
			cancel()
			return persistErr
		},
	}
	inventory := &MockInventoryServiceClient{
		ReleaseFunc: func(cleanupCtx context.Context, id, reason string) (bool, error) {
			if cleanupCtx.Err() != nil || id != "order-retry" || reason != "order_creation_failed" {
				t.Fatalf("unexpected compensation context or arguments: %v, %q, %q", cleanupCtx.Err(), id, reason)
			}
			return true, nil
		},
	}
	store, err := domain.NewStore("store-1", "terr-1", "Toko ABC", "Jl. ABC", -6.9, 107.6, 50000000)
	if err != nil {
		t.Fatal(err)
	}
	uc := application.NewCreateOrderUseCase(repo, &MockPriceProvider{}).
		WithInventory(&MockStoreRepoForOrder{store: store}, &MockWarehouseRepoForOrder{warehouseID: "wh-1"}, inventory)

	out, err := uc.Execute(ctx, application.CreateOrderInput{
		OrderID: "order-retry",
		StoreID: "store-1",
		Channel: "field_visit",
		Items:   []application.CreateOrderItemInput{{ProductID: "prod-1", Qty: 5}},
	})
	if out != nil || !errors.Is(err, persistErr) || !inventory.ReserveCalled || !inventory.ReleaseCalled {
		t.Fatalf("expected the original error and released reservation, got out=%v err=%v inventory=%+v", out, err, inventory)
	}
}

func TestCreateOrder_WithInventoryReservation_InsufficientStock(t *testing.T) {
	// Arrange
	mockOrderRepo := &MockOrderRepository{}
	mockPrice := &MockPriceProvider{}
	store, _ := domain.NewStore("store-1", "terr-1", "Toko ABC", "Jl. ABC", -6.9, 107.6, 50000000)
	mockStoreRepo := &MockStoreRepoForOrder{store: store}
	mockWarehouseRepo := &MockWarehouseRepoForOrder{warehouseID: "wh-1"}
	mockInvClient := &MockInventoryServiceClient{
		ReserveFunc: func(ctx context.Context, orderID, warehouseID string, items []domain.InventoryStockItem, ttlSeconds int) (bool, string, error) {
			return false, "insufficient_stock", nil
		},
	}

	uc := application.NewCreateOrderUseCase(mockOrderRepo, mockPrice).
		WithInventory(mockStoreRepo, mockWarehouseRepo, mockInvClient)

	input := application.CreateOrderInput{
		StoreID: "store-1",
		Channel: "field_visit",
		Items: []application.CreateOrderItemInput{
			{ProductID: "prod-1", Qty: 500},
		},
	}

	// Act
	_, err := uc.Execute(context.Background(), input)

	// Assert
	if err == nil {
		t.Fatal("expected error due to insufficient stock, got nil")
	}
	if !errors.Is(err, domain.ErrInsufficientStock) {
		t.Fatalf("expected ErrInsufficientStock, got %v", err)
	}
	if mockOrderRepo.SavedOrder != nil {
		t.Fatal("order should NOT be saved if reservation fails")
	}
}

func TestCancelOrder_WithInventoryRelease(t *testing.T) {
	// Arrange
	salesRepID := "rep-1"
	order, _ := domain.NewOrder("order-1", "store-1", &salesRepID, nil, domain.ChannelFieldVisit, time.Now().UTC())
	order.Status = domain.OrderStatusPending

	mockOrderRepo := &MockOrderRepository{
		SavedOrder: order,
		FindByIDFunc: func(ctx context.Context, id string) (*domain.Order, error) {
			return order, nil
		},
	}
	mockInvClient := &MockInventoryServiceClient{}

	cancelUC := application.NewCancelOrderUseCase(mockOrderRepo).WithInventory(mockInvClient)

	// Act
	err := cancelUC.Execute(context.Background(), application.CancelOrderInput{
		OrderID:    "order-1",
		SalesRepID: "rep-1",
	})

	// Assert
	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}
	if !mockInvClient.ReleaseCalled {
		t.Fatal("expected inventory ReleaseStock to be called on order cancel")
	}
	if order.Status != domain.OrderStatusCancelled {
		t.Errorf("expected order status cancelled, got %s", order.Status)
	}
}

// MockCreditRiskEvaluator implements domain.CreditRiskEvaluator for unit testing.
type MockCreditRiskEvaluator struct {
	EvaluateFunc func(ctx context.Context, storeID string, amount float64) (*domain.CreditRiskAssessment, error)
	Called       bool
}

func TestCreateOrder_CreditRiskFailureDoesNotSaveOrder(t *testing.T) {
	repo := &MockOrderRepository{}
	uc := application.NewCreateOrderUseCase(repo, &MockPriceProvider{}).WithAI(&MockCreditRiskEvaluator{
		EvaluateFunc: func(context.Context, string, float64) (*domain.CreditRiskAssessment, error) {
			return nil, errors.New("service unavailable")
		},
	})

	_, err := uc.Execute(context.Background(), application.CreateOrderInput{
		StoreID: "store-1", Channel: "field_visit",
		Items: []application.CreateOrderItemInput{{ProductID: "product-1", Qty: 1}},
	})
	if !errors.Is(err, application.ErrCreditRiskUnavailable) || repo.SavedOrder != nil {
		t.Fatalf("expected credit risk failure without saving an order, got err=%v order=%v", err, repo.SavedOrder)
	}
}

func TestCreateOrder_WithoutInventoryDoesNotSaveOrder(t *testing.T) {
	repo := &MockOrderRepository{}
	uc := application.NewCreateOrderUseCase(repo, &MockPriceProvider{})

	_, err := uc.Execute(context.Background(), application.CreateOrderInput{
		StoreID: "store-1", Channel: "field_visit",
		Items: []application.CreateOrderItemInput{{ProductID: "product-1", Qty: 1}},
	})
	if err == nil || !strings.Contains(err.Error(), "inventory reservation is unavailable") || repo.SavedOrder != nil {
		t.Fatalf("expected inventory failure without saving an order, got err=%v order=%v", err, repo.SavedOrder)
	}
}

func (m *MockCreditRiskEvaluator) EvaluateCreditRisk(ctx context.Context, storeID string, amount float64) (*domain.CreditRiskAssessment, error) {
	m.Called = true
	if m.EvaluateFunc != nil {
		return m.EvaluateFunc(ctx, storeID, amount)
	}
	return &domain.CreditRiskAssessment{
		StoreID:   storeID,
		RiskScore: 90.0,
		RiskTier:  "LOW",
		Decision:  "APPROVE",
		Reasoning: "Good credit standing",
	}, nil
}

func TestCreateOrder_WithAICreditRisk_Approve(t *testing.T) {
	mockOrderRepo := &MockOrderRepository{}
	mockPriceProvider := &MockPriceProvider{
		GetPriceFunc: func(ctx context.Context, productID string) (float64, error) {
			return 15000, nil
		},
	}
	mockAI := &MockCreditRiskEvaluator{
		EvaluateFunc: func(ctx context.Context, storeID string, amount float64) (*domain.CreditRiskAssessment, error) {
			return &domain.CreditRiskAssessment{
				StoreID:   storeID,
				RiskScore: 88.0,
				RiskTier:  "LOW",
				Decision:  "APPROVE",
				Reasoning: "Healthy credit utilization",
			}, nil
		},
	}

	uc := withTestInventory(application.NewCreateOrderUseCase(mockOrderRepo, mockPriceProvider).WithAI(mockAI), "store-1")

	salesRepID := "rep-1"
	out, err := uc.Execute(context.Background(), application.CreateOrderInput{
		StoreID:    "store-1",
		SalesRepID: &salesRepID,
		Channel:    "field_visit",
		Items:      []application.CreateOrderItemInput{{ProductID: "prod-1", Qty: 2}},
	})

	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}
	if !mockAI.Called {
		t.Fatal("expected AI credit risk evaluation to be called")
	}
	if out.TotalAmount != 30000 {
		t.Errorf("expected total amount 30000, got %f", out.TotalAmount)
	}
}

func TestCreateOrder_WithAICreditRisk_ForceCOD_Rejects(t *testing.T) {
	mockOrderRepo := &MockOrderRepository{}
	mockPriceProvider := &MockPriceProvider{
		GetPriceFunc: func(ctx context.Context, productID string) (float64, error) {
			return 50000, nil
		},
	}
	mockAI := &MockCreditRiskEvaluator{
		EvaluateFunc: func(ctx context.Context, storeID string, amount float64) (*domain.CreditRiskAssessment, error) {
			return &domain.CreditRiskAssessment{
				StoreID:   storeID,
				RiskScore: 35.0,
				RiskTier:  "HIGH",
				Decision:  "FORCE_COD",
				Reasoning: "Store has multiple overdue invoices",
			}, nil
		},
	}

	uc := application.NewCreateOrderUseCase(mockOrderRepo, mockPriceProvider).WithAI(mockAI)

	salesRepID := "rep-1"
	_, err := uc.Execute(context.Background(), application.CreateOrderInput{
		StoreID:    "store-delinquent",
		SalesRepID: &salesRepID,
		Channel:    "field_visit",
		Items:      []application.CreateOrderItemInput{{ProductID: "prod-1", Qty: 4}},
	})

	if !errors.Is(err, domain.ErrCreditRiskRejected) {
		t.Fatalf("expected ErrCreditRiskRejected, got %v", err)
	}
	if mockOrderRepo.SavedOrder != nil {
		t.Fatal("order should NOT be saved when AI rejects credit terms")
	}
}

func TestCreateOrder_WithAICreditRisk_SupervisorReview_PendingStatus(t *testing.T) {
	mockOrderRepo := &MockOrderRepository{}
	mockPriceProvider := &MockPriceProvider{
		GetPriceFunc: func(ctx context.Context, productID string) (float64, error) {
			return 25000, nil
		},
	}
	mockAI := &MockCreditRiskEvaluator{
		EvaluateFunc: func(ctx context.Context, storeID string, amount float64) (*domain.CreditRiskAssessment, error) {
			return &domain.CreditRiskAssessment{
				StoreID:   storeID,
				RiskScore: 62.0,
				RiskTier:  "MEDIUM",
				Decision:  "SUPERVISOR_APPROVAL_REQUIRED",
				Reasoning: "Near credit limit threshold",
			}, nil
		},
	}

	uc := withTestInventory(application.NewCreateOrderUseCase(mockOrderRepo, mockPriceProvider).WithAI(mockAI), "store-borderline")

	salesRepID := "rep-1"
	out, err := uc.Execute(context.Background(), application.CreateOrderInput{
		StoreID:    "store-borderline",
		SalesRepID: &salesRepID,
		Channel:    "field_visit",
		Items:      []application.CreateOrderItemInput{{ProductID: "prod-1", Qty: 2}},
	})

	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}
	if out.Status != string(domain.OrderStatusPending) {
		t.Errorf("expected pending status for supervisor review, got %s", out.Status)
	}
}
