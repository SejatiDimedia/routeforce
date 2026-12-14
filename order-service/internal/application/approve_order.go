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
	orderRepo   domain.OrderApprovalRepository
	productRepo domain.ProductRepository
}

func NewApproveOrderUseCase(orderRepo domain.OrderApprovalRepository) *ApproveOrderUseCase {
	return &ApproveOrderUseCase{orderRepo: orderRepo}
}

func (uc *ApproveOrderUseCase) WithProductRepo(productRepo domain.ProductRepository) *ApproveOrderUseCase {
	uc.productRepo = productRepo
	return uc
}

func (uc *ApproveOrderUseCase) Execute(ctx context.Context, input ApproveOrderInput) (*OrderDetailOutput, error) {
	order, err := uc.orderRepo.FindByID(ctx, input.OrderID)
	if err != nil {
		return nil, err
	}

	approverRole := input.ApproverRole
	if approverRole == "" {
		approverRole = domain.RoleSupervisor
	}
	approverName := input.ApproverName
	if approverName == "" {
		approverName = "Authorized Approver"
	}

	previous := domain.OrderApprovalSnapshot{
		Status: order.Status, Tier: order.ApprovalTier, Level: order.CurrentApprovalLevel, TotalAmount: order.TotalAmount,
	}
	previousState := string(previous.Level)
	if previousState == "" {
		previousState = string(previous.Status)
	}

	action, newState, isFullyConfirmed, err := order.Approve(approverRole, approverName, input.Reason)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	audit := &domain.AuditTrailEntry{
		OrderID:       order.ID,
		ActorID:       &input.ApproverID,
		ActorName:     approverName,
		ActorRole:     string(approverRole),
		Action:        action,
		PreviousState: previousState,
		NewState:      string(newState),
		Reason:        input.Reason,
		CreatedAt:     now,
	}

	var event *domain.OutboxEvent
	if isFullyConfirmed {
		payload, err := json.Marshal(map[string]any{
			"order_id": order.ID, "store_id": order.StoreID, "sales_rep_id": order.SalesRepID,
			"total_amount": order.TotalAmount, "status": string(order.Status), "confirmed_at": now,
		})
		if err != nil {
			return nil, fmt.Errorf("marshal order confirmation: %w", err)
		}
		event, err = domain.NewOutboxEvent(uuid.NewString(), "order", order.ID, "order.confirmed", payload)
		if err != nil {
			return nil, fmt.Errorf("build order confirmation event: %w", err)
		}
	}

	if err := uc.orderRepo.SaveApproval(ctx, order, previous, audit, event); err != nil {
		return nil, fmt.Errorf("persist order approval: %w", err)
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
