package application_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

func TestCheckoutVisit_Success(t *testing.T) {
	// Arrange
	visitRepo := newMockVisitRepository()
	checkinTime := time.Date(2026, 9, 23, 9, 0, 0, 0, time.UTC)
	visit, err := domain.NewVisit(
		"01HZY3K8N9QXR7VW2M4F8D6T5P",
		"store-uuid-001",
		"rep-uuid-101",
		checkinTime,
		-6.8912,
		107.5982,
	)
	if err != nil {
		t.Fatalf("failed to create fixture visit: %v", err)
	}
	_ = visitRepo.Save(context.Background(), visit)

	useCase := application.NewCheckoutVisitUseCase(visitRepo)

	checkoutTime := checkinTime.Add(35 * time.Minute)
	input := application.CheckoutVisitInput{
		VisitID:          "01HZY3K8N9QXR7VW2M4F8D6T5P",
		SalesRepID:       "rep-uuid-101",
		CheckoutAtClient: checkoutTime,
	}

	// Act
	output, err := useCase.Execute(context.Background(), input)

	// Assert
	if err != nil {
		t.Fatalf("expected no error, got: %v", err)
	}
	if output.VisitID != "01HZY3K8N9QXR7VW2M4F8D6T5P" {
		t.Errorf("expected VisitID to match, got %s", output.VisitID)
	}
	if output.DurationMinutes != 35.0 {
		t.Errorf("expected DurationMinutes 35.0, got: %f", output.DurationMinutes)
	}
	if output.CheckoutAtClient != checkoutTime {
		t.Errorf("expected CheckoutAtClient to match")
	}

	// Verify repo update
	updated, _ := visitRepo.FindByID(context.Background(), "01HZY3K8N9QXR7VW2M4F8D6T5P")
	if updated.CheckoutAtClient == nil {
		t.Errorf("expected CheckoutAtClient to be persisted")
	}
}

func TestCheckoutVisit_VisitNotFound(t *testing.T) {
	// Arrange
	visitRepo := newMockVisitRepository()
	useCase := application.NewCheckoutVisitUseCase(visitRepo)

	input := application.CheckoutVisitInput{
		VisitID:          "non-existent-visit-id",
		SalesRepID:       "rep-uuid-101",
		CheckoutAtClient: time.Now().UTC(),
	}

	// Act
	_, err := useCase.Execute(context.Background(), input)

	// Assert
	if !errors.Is(err, domain.ErrVisitNotFound) {
		t.Errorf("expected ErrVisitNotFound, got: %v", err)
	}
}

func TestCheckoutVisit_UnauthorizedSalesRep(t *testing.T) {
	// Arrange
	visitRepo := newMockVisitRepository()
	visit, _ := domain.NewVisit(
		"01HZY3K8N9QXR7VW2M4F8D6T5P",
		"store-uuid-001",
		"rep-uuid-original-owner",
		time.Now().UTC().Add(-30*time.Minute),
		-6.8912,
		107.5982,
	)
	_ = visitRepo.Save(context.Background(), visit)

	useCase := application.NewCheckoutVisitUseCase(visitRepo)

	input := application.CheckoutVisitInput{
		VisitID:          "01HZY3K8N9QXR7VW2M4F8D6T5P",
		SalesRepID:       "rep-uuid-attacker-or-different-rep",
		CheckoutAtClient: time.Now().UTC(),
	}

	// Act
	_, err := useCase.Execute(context.Background(), input)

	// Assert
	if !errors.Is(err, domain.ErrUnauthorizedVisitAccess) {
		t.Errorf("expected ErrUnauthorizedVisitAccess, got: %v", err)
	}
}

func TestCheckoutVisit_EarlierThanCheckin(t *testing.T) {
	// Arrange
	visitRepo := newMockVisitRepository()
	checkinTime := time.Date(2026, 9, 23, 10, 0, 0, 0, time.UTC)
	visit, _ := domain.NewVisit(
		"01HZY3K8N9QXR7VW2M4F8D6T5P",
		"store-uuid-001",
		"rep-uuid-101",
		checkinTime,
		-6.8912,
		107.5982,
	)
	_ = visitRepo.Save(context.Background(), visit)

	useCase := application.NewCheckoutVisitUseCase(visitRepo)

	// Checkout requested 15 minutes before checkin!
	earlierCheckout := checkinTime.Add(-15 * time.Minute)
	input := application.CheckoutVisitInput{
		VisitID:          "01HZY3K8N9QXR7VW2M4F8D6T5P",
		SalesRepID:       "rep-uuid-101",
		CheckoutAtClient: earlierCheckout,
	}

	// Act
	_, err := useCase.Execute(context.Background(), input)

	// Assert
	if !errors.Is(err, domain.ErrInvalidCheckoutTime) {
		t.Errorf("expected ErrInvalidCheckoutTime, got: %v", err)
	}
}

func TestCheckoutVisit_AlreadyCheckedOut(t *testing.T) {
	// Arrange
	visitRepo := newMockVisitRepository()
	checkinTime := time.Date(2026, 9, 23, 10, 0, 0, 0, time.UTC)
	visit, _ := domain.NewVisit(
		"01HZY3K8N9QXR7VW2M4F8D6T5P",
		"store-uuid-001",
		"rep-uuid-101",
		checkinTime,
		-6.8912,
		107.5982,
	)
	// Perform first checkout
	_ = visit.Checkout(checkinTime.Add(20 * time.Minute))
	_ = visitRepo.Save(context.Background(), visit)

	useCase := application.NewCheckoutVisitUseCase(visitRepo)

	input := application.CheckoutVisitInput{
		VisitID:          "01HZY3K8N9QXR7VW2M4F8D6T5P",
		SalesRepID:       "rep-uuid-101",
		CheckoutAtClient: checkinTime.Add(40 * time.Minute),
	}

	// Act
	_, err := useCase.Execute(context.Background(), input)

	// Assert
	if !errors.Is(err, domain.ErrVisitAlreadyCheckedOut) {
		t.Errorf("expected ErrVisitAlreadyCheckedOut, got: %v", err)
	}
}
