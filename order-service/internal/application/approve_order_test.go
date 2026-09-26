package application_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

func TestApproveOrder_Success(t *testing.T) {
	// Arrange
	orderRepo := newMockOrderRepository()
	order, err := domain.NewOrder("order-large-1", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	if err != nil {
		t.Fatalf("unexpected error creating order: %v", err)
	}
	_ = order.AddItem("item-1", "prod-1", 50, 100000, "large order") // Total: 5.000.000
	_ = orderRepo.Save(context.Background(), order)

	uc := application.NewApproveOrderUseCase(orderRepo)

	// Act
	output, err := uc.Execute(context.Background(), application.ApproveOrderInput{
		OrderID:    "order-large-1",
		ApproverID: "spv-1",
	})

	// Assert
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if output.Status != string(domain.OrderStatusConfirmed) {
		t.Errorf("expected status '%s', got '%s'", domain.OrderStatusConfirmed, output.Status)
	}

	savedOrder, _ := orderRepo.FindByID(context.Background(), "order-large-1")
	if savedOrder.Status != domain.OrderStatusConfirmed {
		t.Errorf("expected saved order status to be confirmed, got %s", savedOrder.Status)
	}
}

func TestApproveOrder_NotFound(t *testing.T) {
	orderRepo := newMockOrderRepository()
	uc := application.NewApproveOrderUseCase(orderRepo)

	_, err := uc.Execute(context.Background(), application.ApproveOrderInput{
		OrderID:    "non-existent-order",
		ApproverID: "spv-1",
	})

	if !errors.Is(err, domain.ErrOrderNotFound) {
		t.Errorf("expected ErrOrderNotFound, got %v", err)
	}
}

func TestApproveOrder_InvalidState_AlreadyConfirmed(t *testing.T) {
	orderRepo := newMockOrderRepository()
	order, _ := domain.NewOrder("order-confirmed-1", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	order.Confirm()
	_ = orderRepo.Save(context.Background(), order)

	uc := application.NewApproveOrderUseCase(orderRepo)

	_, err := uc.Execute(context.Background(), application.ApproveOrderInput{
		OrderID:    "order-confirmed-1",
		ApproverID: "spv-1",
	})

	if !errors.Is(err, domain.ErrOrderCannotBeModified) {
		t.Errorf("expected ErrOrderCannotBeModified, got %v", err)
	}
}

func TestApproveOrder_InvalidState_Cancelled(t *testing.T) {
	orderRepo := newMockOrderRepository()
	order, _ := domain.NewOrder("order-cancelled-1", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	_ = order.Cancel()
	_ = orderRepo.Save(context.Background(), order)

	uc := application.NewApproveOrderUseCase(orderRepo)

	_, err := uc.Execute(context.Background(), application.ApproveOrderInput{
		OrderID:    "order-cancelled-1",
		ApproverID: "spv-1",
	})

	if !errors.Is(err, domain.ErrOrderCannotBeModified) {
		t.Errorf("expected ErrOrderCannotBeModified, got %v", err)
	}
}
