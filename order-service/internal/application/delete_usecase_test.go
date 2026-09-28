package application_test

import (
	"context"
	"testing"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type MockDeleteProductRepo struct {
	deleteAction string
	deleteErr    error
}

func (m *MockDeleteProductRepo) FindByID(ctx context.Context, id string) (*domain.Product, error) {
	return nil, nil
}
func (m *MockDeleteProductRepo) FindBySKU(ctx context.Context, sku string) (*domain.Product, error) {
	return nil, nil
}
func (m *MockDeleteProductRepo) FindAllActive(ctx context.Context) ([]*domain.Product, error) {
	return nil, nil
}
func (m *MockDeleteProductRepo) FindAll(ctx context.Context) ([]*domain.Product, error) {
	return nil, nil
}
func (m *MockDeleteProductRepo) Save(ctx context.Context, product *domain.Product) error {
	return nil
}
func (m *MockDeleteProductRepo) Delete(ctx context.Context, id string) (string, error) {
	return m.deleteAction, m.deleteErr
}

type MockDeleteStoreRepo struct {
	deleteAction string
	deleteErr    error
}

func (m *MockDeleteStoreRepo) FindByID(ctx context.Context, id string) (*domain.Store, error) {
	return nil, nil
}
func (m *MockDeleteStoreRepo) FindBySalesRepID(ctx context.Context, salesRepID string) ([]*domain.Store, error) {
	return nil, nil
}
func (m *MockDeleteStoreRepo) FindAll(ctx context.Context) ([]*domain.Store, error) {
	return nil, nil
}
func (m *MockDeleteStoreRepo) Save(ctx context.Context, store *domain.Store) error {
	return nil
}
func (m *MockDeleteStoreRepo) Delete(ctx context.Context, id string) (string, error) {
	return m.deleteAction, m.deleteErr
}

func TestDeleteProduct_PermanentlyDeleted(t *testing.T) {
	repo := &MockDeleteProductRepo{deleteAction: "deleted"}
	uc := application.NewDeleteProductUseCase(repo)

	out, err := uc.Execute(context.Background(), application.DeleteProductInput{
		ProductID: "prod-1",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if out.Action != "deleted" {
		t.Errorf("expected action 'deleted', got %s", out.Action)
	}
}

func TestDeleteProduct_ArchivedWhenHasHistory(t *testing.T) {
	repo := &MockDeleteProductRepo{deleteAction: "archived"}
	uc := application.NewDeleteProductUseCase(repo)

	out, err := uc.Execute(context.Background(), application.DeleteProductInput{
		ProductID: "prod-2",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if out.Action != "archived" {
		t.Errorf("expected action 'archived', got %s", out.Action)
	}
}

func TestDeleteStore_PermanentlyDeleted(t *testing.T) {
	repo := &MockDeleteStoreRepo{deleteAction: "deleted"}
	uc := application.NewDeleteStoreUseCase(repo)

	out, err := uc.Execute(context.Background(), application.DeleteStoreInput{
		StoreID: "store-1",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if out.Action != "deleted" {
		t.Errorf("expected action 'deleted', got %s", out.Action)
	}
}

func TestDeleteStore_ArchivedWhenHasHistory(t *testing.T) {
	repo := &MockDeleteStoreRepo{deleteAction: "archived"}
	uc := application.NewDeleteStoreUseCase(repo)

	out, err := uc.Execute(context.Background(), application.DeleteStoreInput{
		StoreID: "store-2",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if out.Action != "archived" {
		t.Errorf("expected action 'archived', got %s", out.Action)
	}
}
