package application

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"routeforce/order-service/internal/domain"
)

var (
	ErrEmptyDeviceID = errors.New("device_id cannot be empty")
)

type SyncVisitItem struct {
	LocalID          string     `json:"local_id"`
	StoreID          string     `json:"store_id"`
	CheckinAtClient  time.Time  `json:"checkin_at_client"`
	CheckinLat       float64    `json:"checkin_lat"`
	CheckinLng       float64    `json:"checkin_lng"`
	CheckoutAtClient *time.Time `json:"checkout_at_client,omitempty"`
}

type SyncOrderItem struct {
	ProductID string `json:"product_id"`
	Qty       int    `json:"qty"`
	Notes     string `json:"notes,omitempty"`
}

type SyncOrderRecord struct {
	LocalID         string          `json:"local_id"`
	StoreID         string          `json:"store_id"`
	VisitLocalID    *string         `json:"visit_local_id,omitempty"`
	CreatedAtClient time.Time       `json:"created_at_client"`
	Items           []SyncOrderItem `json:"items"`
}

type SyncBatchInput struct {
	DeviceID   string            `json:"device_id"`
	SalesRepID string            `json:"-"`
	Visits     []SyncVisitItem   `json:"visits"`
	Orders     []SyncOrderRecord `json:"orders"`
}

type SyncedVisitResult struct {
	LocalID      string `json:"local_id"`
	ServerStatus string `json:"server_status"`
}

type SyncedOrderResult struct {
	LocalID      string `json:"local_id"`
	ServerStatus string `json:"server_status"`
}

type SyncConflictResult struct {
	LocalID            string `json:"local_id"`
	Reason             string `json:"reason"`
	ResolutionRequired bool   `json:"resolution_required"`
}

type SyncBatchOutput struct {
	SyncedVisits []SyncedVisitResult  `json:"synced_visits"`
	SyncedOrders []SyncedOrderResult  `json:"synced_orders"`
	Conflicts    []SyncConflictResult `json:"conflicts"`
	HasConflicts bool                 `json:"-"`
}

type SyncBatchUseCase struct {
	visitRepo       domain.VisitRepository
	orderRepo       domain.OrderRepository
	storeRepo       domain.StoreRepository
	priceProvider   domain.ProductPriceProvider
	warehouseRepo   domain.WarehouseRepository
	inventoryClient domain.InventoryServiceClient
	conflictRepo    domain.ConflictRepository
	aiClient        domain.CreditRiskEvaluator
	auditTrailRepo  domain.AuditTrailRepository
	staffRepo       domain.StaffRepository
}

func NewSyncBatchUseCase(
	visitRepo domain.VisitRepository,
	orderRepo domain.OrderRepository,
	storeRepo domain.StoreRepository,
	priceProvider domain.ProductPriceProvider,
	conflictRepo domain.ConflictRepository,
) *SyncBatchUseCase {
	return &SyncBatchUseCase{
		visitRepo:     visitRepo,
		orderRepo:     orderRepo,
		storeRepo:     storeRepo,
		priceProvider: priceProvider,
		conflictRepo:  conflictRepo,
	}
}

func (uc *SyncBatchUseCase) WithAI(aiClient domain.CreditRiskEvaluator) *SyncBatchUseCase {
	uc.aiClient = aiClient
	return uc
}

func (uc *SyncBatchUseCase) WithInventory(
	warehouseRepo domain.WarehouseRepository,
	inventoryClient domain.InventoryServiceClient,
) *SyncBatchUseCase {
	uc.warehouseRepo = warehouseRepo
	uc.inventoryClient = inventoryClient
	return uc
}

func (uc *SyncBatchUseCase) WithAuditTrail(auditTrailRepo domain.AuditTrailRepository) *SyncBatchUseCase {
	uc.auditTrailRepo = auditTrailRepo
	return uc
}

func (uc *SyncBatchUseCase) WithStaff(staffRepo domain.StaffRepository) *SyncBatchUseCase {
	uc.staffRepo = staffRepo
	return uc
}

func (uc *SyncBatchUseCase) Execute(ctx context.Context, input SyncBatchInput) (*SyncBatchOutput, error) {
	if strings.TrimSpace(input.DeviceID) == "" {
		return nil, ErrEmptyDeviceID
	}

	syncedVisits := make([]SyncedVisitResult, 0, len(input.Visits))
	syncedOrders := make([]SyncedOrderResult, 0, len(input.Orders))
	conflicts := make([]SyncConflictResult, 0)

	// 1. Process Visits
	for _, v := range input.Visits {
		if strings.TrimSpace(v.LocalID) == "" {
			continue
		}

		// Idempotency check: if visit already recorded, check if checkout needs updating, acknowledge and skip
		existingVisit, err := uc.visitRepo.FindByID(ctx, v.LocalID)
		if err == nil && existingVisit != nil {
			if v.CheckoutAtClient != nil && existingVisit.CheckoutAtClient == nil {
				_ = existingVisit.Checkout(*v.CheckoutAtClient)
				_ = uc.visitRepo.Save(ctx, existingVisit)
			}
			syncedVisits = append(syncedVisits, SyncedVisitResult{
				LocalID:      v.LocalID,
				ServerStatus: "recorded",
			})
			continue
		}

		// Validate store existence
		_, err = uc.storeRepo.FindByID(ctx, v.StoreID)
		if err != nil {
			conflictLog, _ := domain.NewSyncConflictLog(
				uuid.New().String(),
				"visit",
				v.LocalID,
				input.DeviceID,
				domain.ConflictTypeStoreMismatch,
				domain.ResolutionManualReview,
			)
			if uc.conflictRepo != nil && conflictLog != nil {
				_ = uc.conflictRepo.Save(ctx, conflictLog)
			}
			conflicts = append(conflicts, SyncConflictResult{
				LocalID:            v.LocalID,
				Reason:             "store_mismatch",
				ResolutionRequired: true,
			})
			continue
		}

		checkinTime := v.CheckinAtClient
		if checkinTime.IsZero() {
			checkinTime = time.Now().UTC()
		}

		visit, err := domain.NewVisit(
			v.LocalID,
			v.StoreID,
			input.SalesRepID,
			checkinTime,
			v.CheckinLat,
			v.CheckinLng,
		)
		if err != nil {
			conflictLog, _ := domain.NewSyncConflictLog(
				uuid.New().String(),
				"visit",
				v.LocalID,
				input.DeviceID,
				domain.ConflictType("validation_error"),
				domain.ResolutionManualReview,
			)
			if uc.conflictRepo != nil && conflictLog != nil {
				_ = uc.conflictRepo.Save(ctx, conflictLog)
			}
			conflicts = append(conflicts, SyncConflictResult{
				LocalID:            v.LocalID,
				Reason:             err.Error(),
				ResolutionRequired: true,
			})
			continue
		}

		visit.MarkSynced(time.Now().UTC())
		if v.CheckoutAtClient != nil && !v.CheckoutAtClient.Before(checkinTime) {
			_ = visit.Checkout(*v.CheckoutAtClient)
		}

		if err := uc.visitRepo.Save(ctx, visit); err != nil {
			return nil, fmt.Errorf("failed to save synced visit %s: %w", v.LocalID, err)
		}

		syncedVisits = append(syncedVisits, SyncedVisitResult{
			LocalID:      v.LocalID,
			ServerStatus: "recorded",
		})
	}

	// 2. Process Orders
	for _, o := range input.Orders {
		var aiDecision string
		var warehouseID string
		if strings.TrimSpace(o.LocalID) == "" {
			continue
		}

		// Idempotency check: if order already exists, acknowledge and skip
		existingOrder, err := uc.orderRepo.FindByID(ctx, o.LocalID)
		if err == nil && existingOrder != nil {
			if err := uc.confirmAutoApprovedStock(ctx, existingOrder); err != nil {
				return nil, err
			}
			syncedOrders = append(syncedOrders, SyncedOrderResult{
				LocalID:      o.LocalID,
				ServerStatus: string(existingOrder.Status),
			})
			continue
		}

		// Validate store
		store, err := uc.storeRepo.FindByID(ctx, o.StoreID)
		if err != nil {
			conflictLog, _ := domain.NewSyncConflictLog(
				uuid.New().String(),
				"order",
				o.LocalID,
				input.DeviceID,
				domain.ConflictTypeStoreMismatch,
				domain.ResolutionManualReview,
			)
			if uc.conflictRepo != nil && conflictLog != nil {
				_ = uc.conflictRepo.Save(ctx, conflictLog)
			}
			conflicts = append(conflicts, SyncConflictResult{
				LocalID:            o.LocalID,
				Reason:             "store_mismatch",
				ResolutionRequired: true,
			})
			continue
		}

		var salesRepPtr *string
		if input.SalesRepID != "" {
			salesRepPtr = &input.SalesRepID
		}

		var visitIDPtr *string
		if o.VisitLocalID != nil && strings.TrimSpace(*o.VisitLocalID) != "" {
			visitIDPtr = o.VisitLocalID
		}

		createdAtClient := o.CreatedAtClient
		if createdAtClient.IsZero() {
			createdAtClient = time.Now().UTC()
		}

		order, err := domain.NewOrder(
			o.LocalID,
			o.StoreID,
			salesRepPtr,
			visitIDPtr,
			domain.ChannelFieldVisit,
			createdAtClient,
		)
		if err != nil {
			conflictLog, _ := domain.NewSyncConflictLog(
				uuid.New().String(),
				"order",
				o.LocalID,
				input.DeviceID,
				domain.ConflictType("validation_error"),
				domain.ResolutionManualReview,
			)
			if uc.conflictRepo != nil && conflictLog != nil {
				_ = uc.conflictRepo.Save(ctx, conflictLog)
			}
			conflicts = append(conflicts, SyncConflictResult{
				LocalID:            o.LocalID,
				Reason:             err.Error(),
				ResolutionRequired: true,
			})
			continue
		}

		for _, item := range o.Items {
			var price float64
			if uc.priceProvider != nil {
				p, err := uc.priceProvider.GetPrice(ctx, item.ProductID)
				if err == nil {
					price = p
				}
			}
			if err := order.AddItem("", item.ProductID, item.Qty, price, item.Notes); err != nil {
				conflictLog, _ := domain.NewSyncConflictLog(
					uuid.New().String(),
					"order",
					o.LocalID,
					input.DeviceID,
					domain.ConflictType("item_validation_error"),
					domain.ResolutionManualReview,
				)
				if uc.conflictRepo != nil && conflictLog != nil {
					_ = uc.conflictRepo.Save(ctx, conflictLog)
				}
				conflicts = append(conflicts, SyncConflictResult{
					LocalID:            o.LocalID,
					Reason:             err.Error(),
					ResolutionRequired: true,
				})
				goto NextOrder
			}
		}

		if err := order.Validate(); err != nil {
			conflictLog, _ := domain.NewSyncConflictLog(
				uuid.New().String(),
				"order",
				o.LocalID,
				input.DeviceID,
				domain.ConflictType("validation_error"),
				domain.ResolutionManualReview,
			)
			if uc.conflictRepo != nil && conflictLog != nil {
				_ = uc.conflictRepo.Save(ctx, conflictLog)
			}
			conflicts = append(conflicts, SyncConflictResult{
				LocalID:            o.LocalID,
				Reason:             err.Error(),
				ResolutionRequired: true,
			})
			continue
		}

		// In Phase 10: Evaluate store credit risk via Python AI Service (gRPC)
		if uc.aiClient != nil && order.TotalAmount > 0 {
			assessment, err := uc.aiClient.EvaluateCreditRisk(ctx, order.StoreID, order.TotalAmount)
			if err != nil {
				return nil, fmt.Errorf("%w: %v", ErrCreditRiskUnavailable, err)
			}
			if assessment == nil {
				return nil, fmt.Errorf("%w: empty response", ErrCreditRiskUnavailable)
			}
			aiDecision = assessment.Decision
			if assessment.Decision == "FORCE_COD" {
				conflictLog, _ := domain.NewSyncConflictLog(
					uuid.New().String(),
					"order",
					o.LocalID,
					input.DeviceID,
					domain.ConflictType("credit_risk_rejected"),
					domain.ResolutionManualReview,
				)
				if uc.conflictRepo != nil && conflictLog != nil {
					_ = uc.conflictRepo.Save(ctx, conflictLog)
				}
				conflicts = append(conflicts, SyncConflictResult{
					LocalID:            o.LocalID,
					Reason:             "credit_risk_rejected: " + assessment.Reasoning,
					ResolutionRequired: true,
				})
				continue
			}
		}

		// Phase 11: Determine Approval Tier & Governance Level
		order.DetermineApprovalTier(aiDecision)

		// Resolve the warehouse before staging the order.
		if uc.inventoryClient != nil && uc.warehouseRepo != nil {
			warehouseID, err = uc.warehouseRepo.FindIDByTerritoryID(ctx, store.TerritoryID)
			if err != nil {
				conflictLog, _ := domain.NewSyncConflictLog(
					uuid.New().String(),
					"order",
					o.LocalID,
					input.DeviceID,
					domain.ConflictTypeStockMismatch,
					domain.ResolutionManualReview,
				)
				if uc.conflictRepo != nil && conflictLog != nil {
					_ = uc.conflictRepo.Save(ctx, conflictLog)
				}
				conflicts = append(conflicts, SyncConflictResult{
					LocalID:            o.LocalID,
					Reason:             "warehouse_not_found",
					ResolutionRequired: true,
				})
				continue
			}

		}

		// Prepare Outbox Event & Immutable Audit Trail
		{
			type orderItemPayload struct {
				ProductID    string  `json:"product_id"`
				Qty          int     `json:"qty"`
				PriceAtOrder float64 `json:"price_at_order"`
				Notes        string  `json:"notes,omitempty"`
			}
			itemsPayload := make([]orderItemPayload, len(order.Items))
			for i, it := range order.Items {
				itemsPayload[i] = orderItemPayload{
					ProductID:    it.ProductID,
					Qty:          it.Qty,
					PriceAtOrder: it.PriceAtOrder,
					Notes:        it.Notes,
				}
			}
			eventPayload := map[string]interface{}{
				"order_id":     order.ID,
				"store_id":     order.StoreID,
				"sales_rep_id": order.SalesRepID,
				"visit_id":     order.VisitID,
				"channel":      string(order.Channel),
				"status":       string(order.Status),
				"total_amount": order.TotalAmount,
				"created_at":   order.CreatedAt,
				"items":        itemsPayload,
			}
			payloadBytes, err := json.Marshal(eventPayload)
			if err != nil {
				return nil, fmt.Errorf("failed to marshal outbox event: %w", err)
			}

			// Publish order.confirmed if auto-approved, so invoice is immediately generated
			eventType := "order.created"
			if order.Status == domain.OrderStatusConfirmed {
				eventType = "order.confirmed"
			}

			outboxEvent, err := domain.NewOutboxEvent(
				uuid.New().String(),
				"order",
				order.ID,
				eventType,
				payloadBytes,
			)
			if err != nil {
				return nil, fmt.Errorf("failed to create outbox event: %w", err)
			}

			if err := saveNewOrderWithStock(ctx, uc.orderRepo, uc.inventoryClient, warehouseID, order, outboxEvent); err != nil {
				if errors.Is(err, ErrInventoryUnavailable) {
					return nil, err
				}
				if errors.Is(err, domain.ErrOrderAlreadyExists) {
					existing, lookupErr := uc.orderRepo.FindByID(ctx, order.ID)
					if lookupErr != nil {
						return nil, fmt.Errorf("failed to read existing order %s: %w", order.ID, lookupErr)
					}
					if err := uc.confirmAutoApprovedStock(ctx, existing); err != nil {
						return nil, err
					}
					syncedOrders = append(syncedOrders, SyncedOrderResult{
						LocalID: o.LocalID, ServerStatus: string(existing.Status),
					})
					continue
				}
				if reservationErr, ok := err.(*stockReservationError); ok {
					conflictReason := reservationErr.reason
					if conflictReason == "" {
						conflictReason = "insufficient_stock"
					}
					conflictLog, _ := domain.NewSyncConflictLog(
						uuid.New().String(), "order", o.LocalID, input.DeviceID,
						domain.ConflictTypeStockMismatch, domain.ResolutionManualReview,
					)
					if uc.conflictRepo != nil && conflictLog != nil {
						_ = uc.conflictRepo.Save(ctx, conflictLog)
					}
					conflicts = append(conflicts, SyncConflictResult{
						LocalID: o.LocalID, Reason: conflictReason, ResolutionRequired: true,
					})
					continue
				}
				return nil, fmt.Errorf("failed to persist order %s with outbox: %w", order.ID, err)
			}

			// Log Immutable Audit Trail (Genesis log & Auto-approve log)
			if uc.auditTrailRepo != nil {
				salesRepName := "Sales Representative"
				if uc.staffRepo != nil && input.SalesRepID != "" {
					if st, err := uc.staffRepo.FindByID(ctx, input.SalesRepID); err == nil && st != nil {
						salesRepName = st.Name
					}
				}

				// 1. Genesis Log: ORDER_CREATED
				_ = uc.auditTrailRepo.Save(ctx, &domain.AuditTrailEntry{
					OrderID:       order.ID,
					ActorName:     salesRepName,
					ActorRole:     "sales_rep",
					Action:        "ORDER_CREATED",
					PreviousState: "draft",
					NewState:      string(order.Status),
					Reason:        fmt.Sprintf("Order created via mobile client for %s (Total: Rp %.0f)", store.Name, order.TotalAmount),
					CreatedAt:     order.CreatedAt,
				})

				// 2. If Auto-Approved, log AUTO_APPROVED
				if order.ApprovalTier == domain.ApprovalTierAuto {
					_ = uc.auditTrailRepo.Save(ctx, &domain.AuditTrailEntry{
						OrderID:       order.ID,
						ActorName:     "System Governance Engine",
						ActorRole:     "system",
						Action:        "AUTO_APPROVED",
						PreviousState: "pending",
						NewState:      "confirmed",
						Reason:        "Order amount < Rp 10M with clean credit risk automatically approved",
						CreatedAt:     time.Now().UTC(),
					})
				}
			}

			if err := uc.confirmAutoApprovedStock(ctx, order); err != nil {
				return nil, err
			}
			syncedOrders = append(syncedOrders, SyncedOrderResult{
				LocalID:      o.LocalID,
				ServerStatus: string(order.Status),
			})
		}

	NextOrder:
	}

	return &SyncBatchOutput{
		SyncedVisits: syncedVisits,
		SyncedOrders: syncedOrders,
		Conflicts:    conflicts,
		HasConflicts: len(conflicts) > 0,
	}, nil
}

func (uc *SyncBatchUseCase) confirmAutoApprovedStock(ctx context.Context, order *domain.Order) error {
	if uc.inventoryClient == nil || uc.warehouseRepo == nil || order.Status != domain.OrderStatusConfirmed || order.ApprovalTier != domain.ApprovalTierAuto {
		return nil
	}
	success, reason, err := uc.inventoryClient.ConfirmStock(ctx, order.ID)
	if err != nil {
		return fmt.Errorf("failed to confirm stock for order %s: %w", order.ID, err)
	}
	if !success {
		return fmt.Errorf("inventory rejected stock confirmation for order %s: %s", order.ID, reason)
	}
	return nil
}
