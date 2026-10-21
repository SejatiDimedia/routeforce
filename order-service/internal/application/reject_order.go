package application

import (
	"context"
	"errors"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"
)

type RejectOrderInput struct {
	OrderID      string
	RejectorID   string
	RejectorName string
	RejectorRole domain.StaffRole
	Reason       string
}

type RejectOrderUseCase struct {
	orderRepo       domain.OrderRepository
	auditTrailRepo  domain.AuditTrailRepository
	inventoryClient domain.InventoryServiceClient
}

func NewRejectOrderUseCase(orderRepo domain.OrderRepository, auditTrailRepo domain.AuditTrailRepository) *RejectOrderUseCase {
	return &RejectOrderUseCase{
		orderRepo:      orderRepo,
		auditTrailRepo: auditTrailRepo,
	}
}

func (uc *RejectOrderUseCase) WithInventory(inventoryClient domain.InventoryServiceClient) *RejectOrderUseCase {
	uc.inventoryClient = inventoryClient
	return uc
}

func (uc *RejectOrderUseCase) Execute(ctx context.Context, input RejectOrderInput) (*OrderDetailOutput, error) {
	if input.Reason == "" {
		return nil, errors.New("rejection reason is required for compliance audit")
	}

	order, err := uc.orderRepo.FindByID(ctx, input.OrderID)
	if err != nil {
		return nil, domain.ErrOrderNotFound
	}

	previousState := string(order.CurrentApprovalLevel)
	if previousState == "" {
		previousState = string(order.Status)
	}

	if err := order.Reject(input.RejectorRole, input.RejectorName, input.Reason); err != nil {
		return nil, err
	}

	if err := uc.orderRepo.Update(ctx, order); err != nil {
		return nil, fmt.Errorf("failed to persist rejected order: %w", err)
	}

	// Catat ke immutable audit trail log
	if uc.auditTrailRepo != nil {
		actorID := input.RejectorID
		_ = uc.auditTrailRepo.Save(ctx, &domain.AuditTrailEntry{
			OrderID:       order.ID,
			ActorID:       &actorID,
			ActorName:     input.RejectorName,
			ActorRole:     string(input.RejectorRole),
			Action:        "REJECTED",
			PreviousState: previousState,
			NewState:      string(domain.ApprovalLevelRejected),
			Reason:        input.Reason,
			CreatedAt:     time.Now().UTC(),
		})
	}

	// Batalkan reservasi stok gudang jika ada
	if uc.inventoryClient != nil {
		_, _ = uc.inventoryClient.ReleaseStock(ctx, order.ID, "order_rejected: "+input.Reason)
	}

	return &OrderDetailOutput{
		ID:                   order.ID,
		StoreID:              order.StoreID,
		SalesRepID:           order.SalesRepID,
		VisitID:              order.VisitID,
		Channel:              string(order.Channel),
		Status:               string(order.Status),
		PaymentStatus:        string(order.PaymentStatus),
		TotalAmount:          order.TotalAmount,
		ApprovalTier:         string(order.ApprovalTier),
		CurrentApprovalLevel: string(order.CurrentApprovalLevel),
		RejectionReason:      order.RejectionReason,
		CreatedAtClient:      order.CreatedAtClient,
		SyncedAt:             order.SyncedAt,
		CreatedAt:            order.CreatedAt,
	}, nil
}
