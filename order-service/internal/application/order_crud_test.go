package application_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

// In-memory mock for domain.OrderRepository
type mockOrderRepository struct {
	orders map[string]*domain.Order
}

func newMockOrderRepository() *mockOrderRepository {
	return &mockOrderRepository{
		orders: make(map[string]*domain.Order),
	}
}

func (m *mockOrderRepository) Save(ctx context.Context, order *domain.Order) error {
	m.orders[order.ID] = order
	return nil
}

func (m *mockOrderRepository) SaveWithOutbox(ctx context.Context, order *domain.Order, event *domain.OutboxEvent) error {
	m.orders[order.ID] = order
	return nil
}

func (m *mockOrderRepository) CreateWithOutbox(ctx context.Context, order *domain.Order, event *domain.OutboxEvent, beforeCommit, compensate func(context.Context) error) error {
	if m.orders[order.ID] != nil {
		return domain.ErrOrderAlreadyExists
	}
	if beforeCommit != nil {
		if err := beforeCommit(ctx); err != nil {
			_ = compensate(context.WithoutCancel(ctx))
			return err
		}
	}
	return m.SaveWithOutbox(ctx, order, event)
}

func (m *mockOrderRepository) FindByID(ctx context.Context, id string) (*domain.Order, error) {
	o, exists := m.orders[id]
	if !exists {
		return nil, domain.ErrOrderNotFound
	}
	return o, nil
}

func (m *mockOrderRepository) FindAll(ctx context.Context, filter domain.OrderFilter) ([]*domain.Order, error) {
	var results []*domain.Order
	for _, o := range m.orders {
		if filter.StoreID != nil && o.StoreID != *filter.StoreID {
			continue
		}
		if filter.SalesRepID != nil && (o.SalesRepID == nil || *o.SalesRepID != *filter.SalesRepID) {
			continue
		}
		if filter.Status != nil && o.Status != *filter.Status {
			continue
		}
		results = append(results, o)
	}
	return results, nil
}

func (m *mockOrderRepository) Update(ctx context.Context, order *domain.Order) error {
	if _, exists := m.orders[order.ID]; !exists {
		return domain.ErrOrderNotFound
	}
	m.orders[order.ID] = order
	return nil
}

// In-memory mock for domain.ProductRepository and ProductPriceProvider
type mockProductRepository struct {
	products map[string]*domain.Product
}

func newMockProductRepository() *mockProductRepository {
	return &mockProductRepository{
		products: make(map[string]*domain.Product),
	}
}

func (m *mockProductRepository) FindByID(ctx context.Context, id string) (*domain.Product, error) {
	p, exists := m.products[id]
	if !exists {
		return nil, domain.ErrProductNotFound
	}
	return p, nil
}

func (m *mockProductRepository) FindBySKU(ctx context.Context, sku string) (*domain.Product, error) {
	for _, p := range m.products {
		if p.SKU == sku {
			return p, nil
		}
	}
	return nil, domain.ErrProductNotFound
}

func (m *mockProductRepository) FindAllActive(ctx context.Context) ([]*domain.Product, error) {
	var active []*domain.Product
	for _, p := range m.products {
		if p.IsActive {
			active = append(active, p)
		}
	}
	return active, nil
}

func (m *mockProductRepository) FindAll(ctx context.Context) ([]*domain.Product, error) {
	var list []*domain.Product
	for _, p := range m.products {
		list = append(list, p)
	}
	return list, nil
}

func (m *mockProductRepository) Save(ctx context.Context, product *domain.Product) error {
	m.products[product.ID] = product
	return nil
}

func (m *mockProductRepository) GetPrice(ctx context.Context, productID string) (float64, error) {
	p, exists := m.products[productID]
	if !exists {
		return 0, domain.ErrProductNotFound
	}
	return p.BasePrice, nil
}

func (m *mockProductRepository) Delete(ctx context.Context, id string) (string, error) {
	delete(m.products, id)
	return "deleted", nil
}

func TestGetOrder_Success(t *testing.T) {
	// Arrange
	orderRepo := newMockOrderRepository()
	productRepo := newMockProductRepository()

	prod, _ := domain.NewProduct("prod-001", "SKU-MGO", "Minyak Goreng 2L", "Sembako", 38000)
	_ = productRepo.Save(context.Background(), prod)

	repID := "rep-001"
	order, _ := domain.NewOrder("order-001", "store-001", &repID, nil, domain.ChannelFieldVisit, time.Now().UTC())
	_ = order.AddItem("item-001", "prod-001", 3, 38000, "Notes")
	_ = orderRepo.Save(context.Background(), order)

	useCase := application.NewGetOrderUseCase(orderRepo, productRepo)

	// Act
	output, err := useCase.Execute(context.Background(), "order-001")

	// Assert
	if err != nil {
		t.Fatalf("expected no error, got: %v", err)
	}
	if output.ID != "order-001" {
		t.Errorf("expected ID order-001, got %s", output.ID)
	}
	if output.TotalAmount != 114000 {
		t.Errorf("expected TotalAmount 114000, got %f", output.TotalAmount)
	}
	if len(output.Items) != 1 {
		t.Fatalf("expected 1 item, got %d", len(output.Items))
	}
	if output.Items[0].ProductName != "Minyak Goreng 2L" {
		t.Errorf("expected enriched product name 'Minyak Goreng 2L', got %s", output.Items[0].ProductName)
	}
	if output.Items[0].Subtotal != 114000 {
		t.Errorf("expected Subtotal 114000, got %f", output.Items[0].Subtotal)
	}
}

func TestListOrders_WithFilter(t *testing.T) {
	// Arrange
	orderRepo := newMockOrderRepository()
	rep1 := "rep-001"
	rep2 := "rep-002"

	order1, _ := domain.NewOrder("order-1", "store-1", &rep1, nil, domain.ChannelFieldVisit, time.Now().UTC())
	order2, _ := domain.NewOrder("order-2", "store-1", &rep2, nil, domain.ChannelFieldVisit, time.Now().UTC())
	order3, _ := domain.NewOrder("order-3", "store-2", &rep1, nil, domain.ChannelSelfOrder, time.Now().UTC())

	_ = orderRepo.Save(context.Background(), order1)
	_ = orderRepo.Save(context.Background(), order2)
	_ = orderRepo.Save(context.Background(), order3)

	useCase := application.NewListOrdersUseCase(orderRepo)

	// Act - filter by rep1
	results, err := useCase.Execute(context.Background(), application.ListOrdersFilter{
		SalesRepID: &rep1,
	})

	// Assert
	if err != nil {
		t.Fatalf("expected no error, got: %v", err)
	}
	if len(results) != 2 {
		t.Errorf("expected 2 orders for rep1, got %d", len(results))
	}
}

func TestUpdateOrder_Success_PendingStatus(t *testing.T) {
	// Arrange
	orderRepo := newMockOrderRepository()
	productRepo := newMockProductRepository()

	prod1, _ := domain.NewProduct("prod-001", "SKU-MGO", "Minyak Goreng 2L", "Sembako", 38000)
	prod2, _ := domain.NewProduct("prod-002", "SKU-BERAS", "Beras Ramos 5kg", "Sembako", 75000)
	_ = productRepo.Save(context.Background(), prod1)
	_ = productRepo.Save(context.Background(), prod2)

	repID := "rep-001"
	order, _ := domain.NewOrder("order-001", "store-001", &repID, nil, domain.ChannelFieldVisit, time.Now().UTC())
	_ = order.AddItem("item-old", "prod-001", 1, 38000, "Old item")
	// Order starts in 'pending' status
	_ = orderRepo.Save(context.Background(), order)

	useCase := application.NewUpdateOrderUseCase(orderRepo, productRepo, productRepo)

	// Act: Update to 2x prod1 and 1x prod2
	input := application.UpdateOrderInput{
		OrderID:    "order-001",
		SalesRepID: "rep-001",
		Items: []application.CreateOrderItemInput{
			{ProductID: "prod-001", Qty: 2, Notes: "Updated qty"},
			{ProductID: "prod-002", Qty: 1, Notes: "Added item"},
		},
	}
	output, err := useCase.Execute(context.Background(), input)

	// Assert
	if err != nil {
		t.Fatalf("expected no error, got: %v", err)
	}
	// Expected Total: 2*38000 + 1*75000 = 76000 + 75000 = 151000
	if output.TotalAmount != 151000 {
		t.Errorf("expected recalculated TotalAmount 151000, got %f", output.TotalAmount)
	}
	if len(output.Items) != 2 {
		t.Errorf("expected 2 items, got %d", len(output.Items))
	}
}

func TestUpdateOrder_Fails_WhenConfirmed(t *testing.T) {
	// Arrange
	orderRepo := newMockOrderRepository()
	productRepo := newMockProductRepository()

	prod, _ := domain.NewProduct("prod-001", "SKU-MGO", "Minyak Goreng 2L", "Sembako", 38000)
	_ = productRepo.Save(context.Background(), prod)

	repID := "rep-001"
	order, _ := domain.NewOrder("order-002", "store-001", &repID, nil, domain.ChannelFieldVisit, time.Now().UTC())
	_ = order.AddItem("item-1", "prod-001", 1, 38000, "")
	order.Confirm() // Order is now confirmed!
	_ = orderRepo.Save(context.Background(), order)

	useCase := application.NewUpdateOrderUseCase(orderRepo, productRepo, productRepo)

	input := application.UpdateOrderInput{
		OrderID:    "order-002",
		SalesRepID: "rep-001",
		Items: []application.CreateOrderItemInput{
			{ProductID: "prod-001", Qty: 5},
		},
	}

	// Act
	_, err := useCase.Execute(context.Background(), input)

	// Assert
	if !errors.Is(err, domain.ErrOrderCannotBeModified) {
		t.Errorf("expected ErrOrderCannotBeModified, got: %v", err)
	}
}

func TestCancelOrder_Success(t *testing.T) {
	// Arrange
	orderRepo := newMockOrderRepository()
	repID := "rep-001"
	order, _ := domain.NewOrder("order-003", "store-001", &repID, nil, domain.ChannelFieldVisit, time.Now().UTC())
	_ = order.AddItem("item-1", "prod-001", 1, 38000, "")
	_ = orderRepo.Save(context.Background(), order)

	useCase := application.NewCancelOrderUseCase(orderRepo)

	// Act
	err := useCase.Execute(context.Background(), application.CancelOrderInput{
		OrderID:    "order-003",
		SalesRepID: "rep-001",
	})

	// Assert
	if err != nil {
		t.Fatalf("expected no error, got: %v", err)
	}

	saved, _ := orderRepo.FindByID(context.Background(), "order-003")
	if saved.Status != domain.OrderStatusCancelled {
		t.Errorf("expected OrderStatusCancelled, got %s", saved.Status)
	}
}

func TestPriceSnapshot_Integrity(t *testing.T) {
	// Arrange: Proving that price_at_order snapshot protects historical orders from price changes
	orderRepo := newMockOrderRepository()
	productRepo := newMockProductRepository()

	prod, _ := domain.NewProduct("prod-001", "SKU-MGO", "Minyak Goreng 2L", "Sembako", 38000)
	_ = productRepo.Save(context.Background(), prod)

	repID := "rep-001"
	order, _ := domain.NewOrder("order-004", "store-001", &repID, nil, domain.ChannelFieldVisit, time.Now().UTC())
	// Snapshot current price (38000)
	_ = order.AddItem("item-1", "prod-001", 2, 38000, "")
	_ = orderRepo.Save(context.Background(), order)

	// Act: Master catalog price increases to 50000 due to inflation/commodity increase
	prod.BasePrice = 50000
	_ = productRepo.Save(context.Background(), prod)

	// Assert: When reading existing order, price_at_order remains 38000 and total remains 76000
	getOrderUC := application.NewGetOrderUseCase(orderRepo, productRepo)
	detail, err := getOrderUC.Execute(context.Background(), "order-004")

	if err != nil {
		t.Fatalf("expected no error, got: %v", err)
	}
	if detail.Items[0].PriceAtOrder != 38000 {
		t.Errorf("expected price_at_order to remain 38000 (snapshot), got %f", detail.Items[0].PriceAtOrder)
	}
	if detail.TotalAmount != 76000 {
		t.Errorf("expected TotalAmount to remain 76000, got %f", detail.TotalAmount)
	}
}
