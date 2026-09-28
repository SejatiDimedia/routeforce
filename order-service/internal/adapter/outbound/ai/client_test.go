package ai_test

import (
	"context"
	"os"
	"testing"
	"time"

	aiadapter "routeforce/order-service/internal/adapter/outbound/ai"
)

func TestAiGrpcClient_EvaluateCreditRisk(t *testing.T) {
	aiAddr := os.Getenv("AI_GRPC_ADDR")
	if aiAddr == "" {
		aiAddr = "127.0.0.1:50053"
	}

	client, err := aiadapter.NewAiGrpcClient(aiAddr)
	if err != nil {
		t.Fatalf("failed to create AI grpc client: %v", err)
	}
	defer client.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	// Evaluate credit risk for a seeded store
	storeID := "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33"
	orderAmount := 75000.0

	assessment, err := client.EvaluateCreditRisk(ctx, storeID, orderAmount)
	if err != nil {
		t.Fatalf("EvaluateCreditRisk failed: %v", err)
	}

	t.Logf("AI Credit Assessment: Store=%s, Score=%.1f, Tier=%s, Decision=%s, Reasoning=%s",
		assessment.StoreID, assessment.RiskScore, assessment.RiskTier, assessment.Decision, assessment.Reasoning)

	if assessment.StoreID != storeID {
		t.Errorf("expected store ID %s, got %s", storeID, assessment.StoreID)
	}
	if assessment.RiskScore < 0 || assessment.RiskScore > 100 {
		t.Errorf("risk score out of bounds: %.2f", assessment.RiskScore)
	}
	if assessment.Decision == "" {
		t.Errorf("expected non-empty decision")
	}
	if assessment.Reasoning == "" {
		t.Errorf("expected non-empty reasoning")
	}
}
