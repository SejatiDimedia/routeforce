package application

import (
	"context"
	"time"

	"routeforce/order-service/internal/domain"
)

type OrderItemDetail struct {
	ID           string  `json:"id"`
	ProductID    string  `json:"product_id"`
	ProductName  string  `json:"product_name,omitempty"`
	ProductSKU   string  `json:"product_sku,omitempty"`
	Qty          int     `json:"qty"`
	PriceAtOrder float64 `json:"price_at_order"`
	Subtotal     float64 `json:"subtotal"`
	Notes        string  `json:"notes,omitempty"`
}

type OrderDetailOutput struct {
	ID                   string            `json:"id"`
	StoreID              string            `json:"store_id"`
	StoreName            string            `json:"store_name,omitempty"`
	SalesRepID           *string           `json:"sales_rep_id,omitempty"`
	SalesRepName         string            `json:"sales_rep_name,omitempty"`
	VisitID              *string           `json:"visit_id,omitempty"`
	Channel              string            `json:"channel"`
	Status               string            `json:"status"`
	PaymentStatus        string            `json:"payment_status"`
	TotalAmount          float64           `json:"total_amount"`
	ApprovalTier         string            `json:"approval_tier"`
	CurrentApprovalLevel string            `json:"current_approval_level"`
	RejectionReason      string            `json:"rejection_reason,omitempty"`
	CreatedAtClient      time.Time         `json:"created_at_client"`
	SyncedAt             *time.Time        `json:"synced_at,omitempty"`
	CreatedAt            time.Time         `json:"created_at"`
	Items                []OrderItemDetail `json:"items"`
}

type GetOrderUseCase struct {
	orderRepo   domain.OrderRepository
	productRepo domain.ProductRepository
	storeRepo   domain.StoreRepository
	staffRepo   domain.StaffRepository
}

func NewGetOrderUseCase(
	orderRepo domain.OrderRepository,
	productRepo domain.ProductRepository,
) *GetOrderUseCase {
	return &GetOrderUseCase{
		orderRepo:   orderRepo,
		productRepo: productRepo,
	}
}

func (uc *GetOrderUseCase) WithStoreRepo(storeRepo domain.StoreRepository) *GetOrderUseCase {
	uc.storeRepo = storeRepo
	return uc
}

func (uc *GetOrderUseCase) WithStaffRepo(staffRepo domain.StaffRepository) *GetOrderUseCase {
	uc.staffRepo = staffRepo
	return uc
}

func (uc *GetOrderUseCase) Execute(ctx context.Context, orderID string) (*OrderDetailOutput, error) {
	order, err := uc.orderRepo.FindByID(ctx, orderID)
	if err != nil {
		return nil, err
	}

	storeName := ""
	if uc.storeRepo != nil {
		if store, err := uc.storeRepo.FindByID(ctx, order.StoreID); err == nil && store != nil {
			storeName = store.Name
		}
	}

	salesRepName := ""
	if order.SalesRepID != nil && *order.SalesRepID != "" && uc.staffRepo != nil {
		if staff, err := uc.staffRepo.FindByID(ctx, *order.SalesRepID); err == nil && staff != nil {
			salesRepName = staff.Name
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
		StoreName:            storeName,
		SalesRepID:           order.SalesRepID,
		SalesRepName:         salesRepName,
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
