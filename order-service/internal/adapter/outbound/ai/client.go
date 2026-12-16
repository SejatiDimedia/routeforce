package ai

import (
	"context"
	"fmt"
	"time"

	"go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"

	aiv1 "routeforce/order-service/gen/proto/ai/v1"
	"routeforce/order-service/internal/domain"
)

type AiGrpcClient struct {
	client aiv1.AIServiceClient
	conn   *grpc.ClientConn
}

// NewAiGrpcClient initializes a gRPC client connection to the Python AI Service.
func NewAiGrpcClient(addr string) (*AiGrpcClient, error) {
	conn, err := grpc.NewClient(
		addr,
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithStatsHandler(otelgrpc.NewClientHandler()),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to dial ai service at %s: %w", addr, err)
	}

	return &AiGrpcClient{
		client: aiv1.NewAIServiceClient(conn),
		conn:   conn,
	}, nil
}

func (c *AiGrpcClient) Close() error {
	if c.conn != nil {
		return c.conn.Close()
	}
	return nil
}

// EvaluateCreditRisk calls the remote Python AI Service to evaluate credit risk for a given store.
func (c *AiGrpcClient) EvaluateCreditRisk(ctx context.Context, storeID string, orderAmount float64) (*domain.CreditRiskAssessment, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	req := &aiv1.EvaluateCreditRiskRequest{
		StoreId:     storeID,
		OrderAmount: orderAmount,
	}

	res, err := c.client.EvaluateCreditRisk(ctx, req)
	if err != nil {
		return nil, fmt.Errorf("failed to evaluate credit risk via ai-service: %w", err)
	}

	return &domain.CreditRiskAssessment{
		StoreID:              res.StoreId,
		RiskScore:            res.RiskScore,
		RiskTier:             res.RiskTier.String(),
		Decision:             res.Decision.String(),
		CreditLimit:          res.CreditLimit,
		CurrentBalance:       res.CurrentBalance,
		RemainingCredit:      res.RemainingCredit,
		OverdueInvoicesCount: res.OverdueInvoicesCount,
		MaxDaysPastDue:       res.MaxDaysPastDue,
		Reasoning:            res.Reasoning,
	}, nil
}
