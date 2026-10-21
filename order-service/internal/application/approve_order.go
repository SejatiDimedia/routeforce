package application

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"

	"github.com/google/uuid"
)

type ApproveOrderInput struct {
	OrderID      string
	ApproverID   string
	ApproverRole domain.StaffRole
	ApproverName string
	Reason       string
}

type ApproveOrderUseCase struct {
	orderRepo      domain.OrderRepository
	productRepo    domain.ProductRepository
	outboxRepo     domain.OutboxRepository
	auditTrailRepo domain.AuditTrailRepository
}

func NewApproveOrderUseCase(orderRepo domain.OrderRepository) *ApproveOrderUseCase {
	return &ApproveOrderUseCase{orderRepo: orderRepo}
}

func (uc *ApproveOrderUseCase) WithProductRepo(productRepo domain.ProductRepository) *ApproveOrderUseCase {
	uc.productRepo = productRepo
	return uc
}

func (uc *ApproveOrderUseCase) WithOutboxRepo(outboxRepo domain.OutboxRepository) *ApproveOrderUseCase {
	uc.outboxRepo = outboxRepo
	return uc
}

func (uc *ApproveOrderUseCase) WithAuditTrailRepo(auditTrailRepo domain.AuditTrailRepository) *ApproveOrderUseCase {
	uc.auditTrailRepo = auditTrailRepo
	return uc
}

func (uc *ApproveOrderUseCase) Execute(ctx context.Context, input ApproveOrderInput) (*OrderDetailOutput, error) {
	order, err := uc.orderRepo.FindByID(ctx, input.OrderID)
	if err != nil {
		return nil, domain.ErrOrderNotFound
	}

	approverRole := input.ApproverRole
	if approverRole == "" {
		approverRole = domain.RoleSupervisor
	}
	approverName := input.ApproverName
	if approverName == "" {
		approverName = "Authorized Approver"
	}

	previousState := string(order.CurrentApprovalLevel)
	if previousState == "" {
		previousState = string(order.Status)
	}

	// Jalankan multi-tier state machine di domain
	action, newState, isFullyConfirmed, err := order.Approve(approverRole, approverName, input.Reason)
	if err != nil {
		return nil, err
	}

	if err := uc.orderRepo.Update(ctx, order); err != nil {
		return nil, fmt.Errorf("failed to persist approved order: %w", err)
	}

	// Simpan ke riwayat audit trail (immutable)
	if uc.auditTrailRepo != nil {
		actorID := input.ApproverID
		_ = uc.auditTrailRepo.Save(ctx, &domain.AuditTrailEntry{
			OrderID:       order.ID,
			ActorID:       &actorID,
			ActorName:     approverName,
			ActorRole:     string(approverRole),
			Action:        action,
			PreviousState: previousState,
			NewState:      string(newState),
			Reason:        input.Reason,
			CreatedAt:     time.Now().UTC(),
		})
	}

	// Terbitkan outbox event 'order.confirmed' HANYA jika sudah disetujui penuh (Final Sign-off)
	// Jika baru Tier-1 Supervisor yang menaikkan ke Owner, jangan terbitkan invoice dulu.
	if isFullyConfirmed && uc.outboxRepo != nil {
		eventPayload := map[string]interface{}{
			"order_id":     order.ID,
			"store_id":     order.StoreID,
			"sales_rep_id": order.SalesRepID,
			"total_amount": order.TotalAmount,
			"status":       string(order.Status),
			"confirmed_at": time.Now().UTC(),
		}
		payloadBytes, err := json.Marshal(eventPayload)
		if err == nil {
			outboxEvent, err := domain.NewOutboxEvent(
				uuid.New().String(),
				"order",
				order.ID,
				"order.confirmed",
				payloadBytes,
			)
			if err == nil {
				_ = uc.outboxRepo.Save(ctx, outboxEvent)
			}
		}
	}

	items := make([]OrderItemDetail, 0, len(order.Items))
	for _, item := range order.Items {
		itemDetail := OrderItemDetail{
			ID:           item.ID,
			ProductID:    item.ProductID,
			Qty:          item.Qty,
			PriceAtOrder: item.PriceAtOrder,
			Subtotal:     float64(item.Qty) * item.PriceAtOrder,
			Notes:        item.Notes,
		}

		if uc.productRepo != nil {
			if prod, err := uc.productRepo.FindByID(ctx, item.ProductID); err == nil && prod != nil {
				itemDetail.ProductName = prod.Name
				itemDetail.ProductSKU = prod.SKU
			}
		}

		items = append(items, itemDetail)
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
		Items:                items,
	}, nil
}
