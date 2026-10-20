package application_test

import (
	"context"
	"testing"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type MockProductRepoForStock struct {
	products map[string]*domain.Product
}

func newMockProductRepoForStock() *MockProductRepoForStock {
	return &MockProductRepoForStock{
		products: make(map[string]*domain.Product),
	}
}

func (m *MockProductRepoForStock) FindByID(ctx context.Context, id string) (*domain.Product, error) {
	p, ok := m.products[id]
	if !ok {
		return nil, domain.ErrProductNotFound
	}
	return p, nil
}

func (m *MockProductRepoForStock) FindBySKU(ctx context.Context, sku string) (*domain.Product, error) {
	for _, p := range m.products {
		if p.SKU == sku {
			return p, nil
		}
	}
	return nil, domain.ErrProductNotFound
}

func (m *MockProductRepoForStock) FindAllActive(ctx context.Context) ([]*domain.Product, error) {
	var list []*domain.Product
	for _, p := range m.products {
		if p.IsActive {
			list = append(list, p)
		}
	}
	return list, nil
}

func (m *MockProductRepoForStock) FindAll(ctx context.Context) ([]*domain.Product, error) {
	var list []*domain.Product
	for _, p := range m.products {
		list = append(list, p)
	}
	return list, nil
}

func (m *MockProductRepoForStock) Save(ctx context.Context, product *domain.Product) error {
	m.products[product.ID] = product
	return nil
}

func (m *MockProductRepoForStock) Delete(ctx context.Context, id string) (string, error) {
	delete(m.products, id)
	return "deleted", nil
}

type MockWarehouseRepoForStock struct {
	warehouses    []*domain.Warehouse
	stocks        map[string]*domain.WarehouseStockItem
	ensuredCalled bool
}

func newMockWarehouseRepoForStock() *MockWarehouseRepoForStock {
	return &MockWarehouseRepoForStock{
		warehouses: []*domain.Warehouse{
			{ID: "w-1", Name: "Gudang Bandung Timur", TerritoryID: "t-1"},
		},
		stocks: make(map[string]*domain.WarehouseStockItem),
	}
}

func (m *MockWarehouseRepoForStock) FindIDByTerritoryID(ctx context.Context, territoryID string) (string, error) {
	return "w-1", nil
}

func (m *MockWarehouseRepoForStock) FindAll(ctx context.Context) ([]*domain.Warehouse, error) {
	return m.warehouses, nil
}

func (m *MockWarehouseRepoForStock) FindByID(ctx context.Context, id string) (*domain.Warehouse, error) {
	for _, w := range m.warehouses {
		if w.ID == id {
			return w, nil
		}
	}
	return nil, domain.ErrWarehouseNotFound
}

func (m *MockWarehouseRepoForStock) ListWarehouseStocks(ctx context.Context, warehouseID string) ([]*domain.WarehouseStockItem, error) {
	var list []*domain.WarehouseStockItem
	for _, s := range m.stocks {
		if s.WarehouseID == warehouseID {
			list = append(list, s)
		}
	}
	return list, nil
}

func (m *MockWarehouseRepoForStock) AdjustStock(ctx context.Context, warehouseID, productID string, deltaQty float64, mutationType, notes string) (*domain.WarehouseStockItem, error) {
	key := warehouseID + ":" + productID
	item, ok := m.stocks[key]
	if !ok {
		item = &domain.WarehouseStockItem{
			ID:             "stock-1",
			WarehouseID:    warehouseID,
			ProductID:      productID,
			CurrentStock:   0,
			AvailableStock: 0,
		}
		m.stocks[key] = item
	}
	item.CurrentStock += deltaQty
	item.AvailableStock += deltaQty
	return item, nil
}

func (m *MockWarehouseRepoForStock) EnsureProductStockEntries(ctx context.Context, productID string) error {
	m.ensuredCalled = true
	return nil
}

func TestProductUseCases(t *testing.T) {
	productRepo := newMockProductRepoForStock()
	warehouseRepo := newMockWarehouseRepoForStock()

	createUC := application.NewCreateProductUseCase(productRepo, warehouseRepo)
	updateUC := application.NewUpdateProductUseCase(productRepo)

	// 1. Create Product
	p, err := createUC.Execute(context.Background(), application.CreateProductInput{
		SKU:       "SKU-TEST-001",
		Name:      "Kopi Kapal Api 25g",
		Category:  "Minuman",
		BasePrice: 15000,
	})
	if err != nil {
		t.Fatalf("unexpected error creating product: %v", err)
	}
	if p.SKU != "SKU-TEST-001" {
		t.Errorf("expected SKU SKU-TEST-001, got %s", p.SKU)
	}
	if !warehouseRepo.ensuredCalled {
		t.Errorf("expected warehouse stock entries to be ensured")
	}

	// 2. Duplicate SKU rejected
	_, err = createUC.Execute(context.Background(), application.CreateProductInput{
		SKU:       "SKU-TEST-001",
		Name:      "Duplicate",
		Category:  "Minuman",
		BasePrice: 20000,
	})
	if err == nil {
		t.Error("expected duplicate SKU error")
	}

	// 3. Update Product
	newPrice := 17500.0
	newName := "Kopi Kapal Api Special Mix 25g"
	updated, err := updateUC.Execute(context.Background(), application.UpdateProductInput{
		ProductID: p.ID,
		Name:      &newName,
		BasePrice: &newPrice,
	})
	if err != nil {
		t.Fatalf("unexpected error updating product: %v", err)
	}
	if updated.BasePrice != 17500.0 {
		t.Errorf("expected price 17500, got %f", updated.BasePrice)
	}
	if updated.Name != newName {
		t.Errorf("expected name %s, got %s", newName, updated.Name)
	}
}

func TestManageStockUseCase(t *testing.T) {
	productRepo := newMockProductRepoForStock()
	warehouseRepo := newMockWarehouseRepoForStock()
	manageUC := application.NewManageStockUseCase(warehouseRepo, productRepo)

	// List Warehouses
	whs, err := manageUC.ListWarehouses(context.Background())
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(whs) != 1 {
		t.Errorf("expected 1 warehouse, got %d", len(whs))
	}

	// Adjust Stock (+50 units)
	item, err := manageUC.AdjustStock(context.Background(), application.AdjustStockInput{
		WarehouseID: "w-1",
		ProductID:   "p-1",
		DeltaQty:    50,
		Type:        "in",
		Reason:      "Penerimaan Barang Supplier",
	})
	if err != nil {
		t.Fatalf("unexpected error adjusting stock: %v", err)
	}
	if item.CurrentStock != 50 {
		t.Errorf("expected current stock 50, got %f", item.CurrentStock)
	}
}
