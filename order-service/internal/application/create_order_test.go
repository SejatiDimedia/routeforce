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
	SaveFunc     func(ctx context.Context, order *domain.Order) error
	FindByIDFunc func(ctx context.Context, id string) (*domain.Order, error)
	SavedOrder   *domain.Order
}

func (m *MockOrderRepository) Save(ctx context.Context, order *domain.Order) error {
	m.SavedOrder = order
	if m.SaveFunc != nil {
		return m.SaveFunc(ctx, order)
	}
	return nil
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
	uc := application.NewCreateOrderUseCase(mockRepo, mockPrice)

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
	if result.Status != "confirmed" {
		t.Errorf("expected status 'confirmed', got '%s'", result.Status)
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
	uc := application.NewCreateOrderUseCase(mockRepo, mockPrice)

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
