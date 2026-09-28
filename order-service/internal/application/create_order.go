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
	ErrInvalidInput = errors.New("invalid input data")
)

type CreateOrderItemInput struct {
	ProductID string `json:"product_id"`
	Qty       int    `json:"qty"`
	Notes     string `json:"notes,omitempty"`
}

type CreateOrderInput struct {
	OrderID         string                 `json:"id,omitempty"`
	StoreID         string                 `json:"store_id"`
	SalesRepID      *string                `json:"sales_rep_id,omitempty"`
	VisitID         *string                `json:"visit_id,omitempty"`
	Channel         string                 `json:"channel"`
	Status          string                 `json:"status,omitempty"` // optional: defaults to confirmed for Phase 0 compatibility
	Items           []CreateOrderItemInput `json:"items"`
	CreatedAtClient time.Time              `json:"created_at_client,omitempty"`
}

type CreateOrderOutput struct {
	OrderID     string  `json:"order_id"`
	Status      string  `json:"status"`
	TotalAmount float64 `json:"total_amount"`
}

type CreateOrderUseCase struct {
	orderRepo       domain.OrderRepository
	priceProvider   domain.ProductPriceProvider
	storeRepo       domain.StoreRepository
	warehouseRepo   domain.WarehouseRepository
	inventoryClient domain.InventoryServiceClient
	aiClient        domain.CreditRiskEvaluator
}

func NewCreateOrderUseCase(
	orderRepo domain.OrderRepository,
	priceProvider domain.ProductPriceProvider,
) *CreateOrderUseCase {
	return &CreateOrderUseCase{
		orderRepo:     orderRepo,
		priceProvider: priceProvider,
	}
}

func (uc *CreateOrderUseCase) WithAI(aiClient domain.CreditRiskEvaluator) *CreateOrderUseCase {
	uc.aiClient = aiClient
	return uc
}

func (uc *CreateOrderUseCase) WithInventory(
	storeRepo domain.StoreRepository,
	warehouseRepo domain.WarehouseRepository,
	inventoryClient domain.InventoryServiceClient,
) *CreateOrderUseCase {
	uc.storeRepo = storeRepo
	uc.warehouseRepo = warehouseRepo
	uc.inventoryClient = inventoryClient
	return uc
}

func (uc *CreateOrderUseCase) Execute(ctx context.Context, input CreateOrderInput) (*CreateOrderOutput, error) {
	if len(input.Items) == 0 {
		return nil, domain.ErrEmptyItems
	}

	channel := domain.Channel(strings.TrimSpace(input.Channel))
	if !channel.IsValid() {
		return nil, domain.ErrInvalidChannel
	}

	order, err := domain.NewOrder(
		input.OrderID,
		input.StoreID,
		input.SalesRepID,
		input.VisitID,
		channel,
		input.CreatedAtClient,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to initialize order domain model: %w", err)
	}

	for _, item := range input.Items {
		var price float64
		if uc.priceProvider != nil {
			p, err := uc.priceProvider.GetPrice(ctx, item.ProductID)
			if err != nil {
				return nil, fmt.Errorf("failed to retrieve price for product %s: %w", item.ProductID, err)
			}
			price = p
		}

		if err := order.AddItem("", item.ProductID, item.Qty, price, item.Notes); err != nil {
			return nil, fmt.Errorf("failed to add item to order: %w", err)
		}
	}

	if err := order.Validate(); err != nil {
		return nil, fmt.Errorf("order validation failed: %w", err)
	}

	if input.Status != "" {
		order.Status = domain.OrderStatus(input.Status)
	} else if uc.inventoryClient != nil {
		order.Status = domain.OrderStatusPending
	} else {
		// In Phase 0 (without reservation lock), orders default to confirmed
		order.Confirm()
	}

	// In Phase 10: Evaluate store credit risk via Python AI Service (gRPC)
	if uc.aiClient != nil && order.TotalAmount > 0 {
		assessment, err := uc.aiClient.EvaluateCreditRisk(ctx, order.StoreID, order.TotalAmount)
		if err == nil && assessment != nil {
			if assessment.Decision == "FORCE_COD" {
				return nil, fmt.Errorf("%w: %s", domain.ErrCreditRiskRejected, assessment.Reasoning)
			}
			if assessment.Decision == "SUPERVISOR_APPROVAL_REQUIRED" {
				order.Status = domain.OrderStatusPending
			}
		}
	}

	// In Phase 4: Reserve stock with TTL if inventory service is connected
	if uc.inventoryClient != nil && uc.warehouseRepo != nil && uc.storeRepo != nil {
		store, err := uc.storeRepo.FindByID(ctx, order.StoreID)
		if err != nil {
			return nil, fmt.Errorf("failed to retrieve store: %w", err)
		}

		warehouseID, err := uc.warehouseRepo.FindIDByTerritoryID(ctx, store.TerritoryID)
		if err != nil {
			return nil, fmt.Errorf("failed to find warehouse for territory %s: %w", store.TerritoryID, err)
		}

		stockItems := make([]domain.InventoryStockItem, len(order.Items))
		for i, it := range order.Items {
			stockItems[i] = domain.InventoryStockItem{
				ProductID: it.ProductID,
				Qty:       float64(it.Qty),
			}
		}

		success, reason, err := uc.inventoryClient.ReserveStock(ctx, order.ID, warehouseID, stockItems, 900)
		if err != nil {
			return nil, fmt.Errorf("failed to call inventory service: %w", err)
		}
		if !success {
			return nil, fmt.Errorf("%w: %s", domain.ErrInsufficientStock, reason)
		}
	}

	// Create Outbox Event for Transactional Outbox Pattern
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
		return nil, fmt.Errorf("failed to marshal outbox event payload: %w", err)
	}

	outboxEvent, err := domain.NewOutboxEvent(
		uuid.New().String(),
		"order",
		order.ID,
		"order.created",
		payloadBytes,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to create outbox event: %w", err)
	}

	if err := uc.orderRepo.SaveWithOutbox(ctx, order, outboxEvent); err != nil {
		return nil, fmt.Errorf("failed to persist order and outbox event: %w", err)
	}

	return &CreateOrderOutput{
		OrderID:     order.ID,
		Status:      string(order.Status),
		TotalAmount: order.TotalAmount,
	}, nil
}
