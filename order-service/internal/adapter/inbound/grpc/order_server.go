package grpc

import (
	"context"
	"errors"
	"time"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	orderv1 "routeforce/order-service/gen/proto/order/v1"
	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type OrderServer struct {
	orderv1.UnimplementedOrderServiceServer
	createOrderUseCase *application.CreateOrderUseCase
	orderRepo          domain.OrderRepository
}

func NewOrderServer(
	createOrderUseCase *application.CreateOrderUseCase,
	orderRepo domain.OrderRepository,
) *OrderServer {
	return &OrderServer{
		createOrderUseCase: createOrderUseCase,
		orderRepo:          orderRepo,
	}
}

// CreateOrder handles inbound gRPC calls for creating new orders.
func (s *OrderServer) CreateOrder(ctx context.Context, req *orderv1.CreateOrderRequest) (*orderv1.CreateOrderResponse, error) {
	if req == nil {
		return nil, status.Error(codes.InvalidArgument, "request body cannot be empty")
	}

	items := make([]application.CreateOrderItemInput, 0, len(req.GetItems()))
	for _, item := range req.GetItems() {
		items = append(items, application.CreateOrderItemInput{
			ProductID: item.GetProductId(),
			Qty:       int(item.GetQty()),
			Notes:     item.GetNotes(),
		})
	}

	var salesRepID *string
	if rep := req.GetSalesRepId(); rep != "" {
		salesRepID = &rep
	}

	var visitID *string
	if vis := req.GetVisitId(); vis != "" {
		visitID = &vis
	}

	input := application.CreateOrderInput{
		StoreID:         req.GetStoreId(),
		SalesRepID:      salesRepID,
		VisitID:         visitID,
		Channel:         req.GetChannel(),
		Items:           items,
		CreatedAtClient: time.Now().UTC(),
	}

	output, err := s.createOrderUseCase.Execute(ctx, input)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrEmptyStoreID),
			errors.Is(err, domain.ErrInvalidChannel),
			errors.Is(err, domain.ErrEmptyItems),
			errors.Is(err, domain.ErrEmptyProductID),
			errors.Is(err, domain.ErrInvalidQuantity),
			errors.Is(err, domain.ErrInvalidPrice):
			return nil, status.Error(codes.InvalidArgument, err.Error())
		case errors.Is(err, application.ErrInventoryUnavailable), errors.Is(err, application.ErrCreditRiskUnavailable):
			return nil, status.Error(codes.Unavailable, err.Error())
		default:
			return nil, status.Errorf(codes.Internal, "failed to create order: %v", err)
		}
	}

	return &orderv1.CreateOrderResponse{
		OrderId: output.OrderID,
		Status:  output.Status,
	}, nil
}

// GetOrder retrieves an order and its items by order ID.
func (s *OrderServer) GetOrder(ctx context.Context, req *orderv1.GetOrderRequest) (*orderv1.OrderResponse, error) {
	if req == nil || req.GetOrderId() == "" {
		return nil, status.Error(codes.InvalidArgument, "order_id is required")
	}

	order, err := s.orderRepo.FindByID(ctx, req.GetOrderId())
	if err != nil {
		if errors.Is(err, domain.ErrOrderNotFound) {
			return nil, status.Error(codes.NotFound, "order not found")
		}
		return nil, status.Errorf(codes.Internal, "failed to get order: %v", err)
	}

	itemsOutput := make([]*orderv1.OrderItemOutput, 0, len(order.Items))
	for _, item := range order.Items {
		itemsOutput = append(itemsOutput, &orderv1.OrderItemOutput{
			Id:           item.ID,
			ProductId:    item.ProductID,
			Qty:          int32(item.Qty),
			PriceAtOrder: item.PriceAtOrder,
			Notes:        item.Notes,
		})
	}

	var salesRepID string
	if order.SalesRepID != nil {
		salesRepID = *order.SalesRepID
	}

	var visitID string
	if order.VisitID != nil {
		visitID = *order.VisitID
	}

	return &orderv1.OrderResponse{
		Id:            order.ID,
		StoreId:       order.StoreID,
		SalesRepId:    salesRepID,
		VisitId:       visitID,
		Channel:       string(order.Channel),
		Status:        string(order.Status),
		PaymentStatus: string(order.PaymentStatus),
		TotalAmount:   order.TotalAmount,
		CreatedAt:     order.CreatedAt.Format(time.RFC3339),
		Items:         itemsOutput,
	}, nil
}

// SyncOfflineData receives a batch of orders created offline and executes creation for each.
func (s *OrderServer) SyncOfflineData(ctx context.Context, req *orderv1.SyncDataRequest) (*orderv1.SyncDataResponse, error) {
	if req == nil {
		return nil, status.Error(codes.InvalidArgument, "request body cannot be empty")
	}

	syncedIDs := make([]string, 0, len(req.GetOrders()))
	for _, orderReq := range req.GetOrders() {
		resp, err := s.CreateOrder(ctx, orderReq)
		if err != nil {
			// Continue or record conflict (In Phase 0 we return currently processed)
			continue
		}
		syncedIDs = append(syncedIDs, resp.GetOrderId())
	}

	return &orderv1.SyncDataResponse{
		SyncedOrderIds: syncedIDs,
	}, nil
}
