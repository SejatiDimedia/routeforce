package application_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type approvalTestRepo struct {
	*mockOrderRepository
	audit   []*domain.AuditTrailEntry
	events  []*domain.OutboxEvent
	saveErr error
}

func newApprovalTestRepo() *approvalTestRepo {
	return &approvalTestRepo{mockOrderRepository: newMockOrderRepository()}
}

func (r *approvalTestRepo) FindByID(ctx context.Context, id string) (*domain.Order, error) {
	order, err := r.mockOrderRepository.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}
	snapshot := *order
	return &snapshot, nil
}

func (r *approvalTestRepo) SaveApproval(ctx context.Context, order *domain.Order, _ domain.OrderApprovalSnapshot, audit *domain.AuditTrailEntry, event *domain.OutboxEvent) error {
	if r.saveErr != nil {
		return r.saveErr
	}
	r.audit = append(r.audit, audit)
	if event != nil {
		r.events = append(r.events, event)
	}
	return r.Update(ctx, order)
}

func TestApproveOrder_Success(t *testing.T) {
	// Arrange
	orderRepo := newApprovalTestRepo()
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
	if len(orderRepo.audit) != 1 || orderRepo.audit[0].Action != "TIER1_APPROVED" ||
		len(orderRepo.events) != 1 || orderRepo.events[0].EventType != "order.confirmed" {
		t.Fatalf("expected one audit entry and confirmation event, got %v and %v", orderRepo.audit, orderRepo.events)
	}
}

func TestApproveOrder_NotFound(t *testing.T) {
	orderRepo := newApprovalTestRepo()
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
	orderRepo := newApprovalTestRepo()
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
	orderRepo := newApprovalTestRepo()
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

func TestApproveOrder_PropagatesPersistenceFailure(t *testing.T) {
	ctx := context.Background()
	repo := newApprovalTestRepo()
	repo.saveErr = errors.New("outbox write failed")
	order, err := domain.NewOrder("order-approval-failure", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if err := repo.Save(ctx, order); err != nil {
		t.Fatal(err)
	}

	out, err := application.NewApproveOrderUseCase(repo).Execute(ctx, application.ApproveOrderInput{OrderID: order.ID})
	if out != nil || !errors.Is(err, repo.saveErr) {
		t.Fatalf("expected persistence error without approval result, got %v, %v", out, err)
	}
	if order.Status != domain.OrderStatusPending || len(repo.audit) != 0 || len(repo.events) != 0 {
		t.Fatal("failed approval changed the pending order")
	}
}

func TestApproveOrder_TierTwoEndorsementCannotBeRepeated(t *testing.T) {
	ctx := context.Background()
	repo := newApprovalTestRepo()
	order, err := domain.NewOrder("tier-two-order", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	order.DetermineApprovalTier("HIGH_RISK")
	if err := repo.Save(ctx, order); err != nil {
		t.Fatal(err)
	}
	uc := application.NewApproveOrderUseCase(repo)
	input := application.ApproveOrderInput{OrderID: order.ID, ApproverID: "spv-1", ApproverRole: domain.RoleSupervisor}

	output, err := uc.Execute(ctx, input)
	if err != nil || output.CurrentApprovalLevel != string(domain.ApprovalLevelPendingOwner) {
		t.Fatalf("expected supervisor endorsement, got %v, %v", output, err)
	}
	if len(repo.events) != 0 || len(repo.audit) != 1 || repo.audit[0].Action != "TIER1_ENDORSED" {
		t.Fatalf("unexpected endorsement side effects: audit=%v, events=%v", repo.audit, repo.events)
	}
	if _, err := uc.Execute(ctx, input); !errors.Is(err, domain.ErrOrderCannotBeModified) {
		t.Fatalf("expected duplicate endorsement to be rejected, got %v", err)
	}
	input.ApproverRole = domain.RoleOwner
	input.ApproverID = "owner-1"
	if _, err := uc.Execute(ctx, input); err != nil {
		t.Fatal(err)
	}
	if len(repo.audit) != 2 || repo.audit[1].Action != "TIER2_APPROVED" || len(repo.events) != 1 {
		t.Fatalf("unexpected final approval side effects: audit=%v, events=%v", repo.audit, repo.events)
	}
}
