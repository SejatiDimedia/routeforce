package application

import (
	"context"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"
)

type CheckoutVisitInput struct {
	VisitID          string    `json:"id"`
	SalesRepID       string    `json:"sales_rep_id"`
	CheckoutAtClient time.Time `json:"checkout_at_client"`
}

type CheckoutVisitOutput struct {
	VisitID          string    `json:"id"`
	StoreID          string    `json:"store_id"`
	SalesRepID       string    `json:"sales_rep_id"`
	CheckinAtClient  time.Time `json:"checkin_at_client"`
	CheckoutAtClient time.Time `json:"checkout_at_client"`
	DurationMinutes  float64   `json:"duration_minutes"`
	SyncedAt         time.Time `json:"synced_at"`
}

type CheckoutVisitUseCase struct {
	visitRepo domain.VisitRepository
}

func NewCheckoutVisitUseCase(visitRepo domain.VisitRepository) *CheckoutVisitUseCase {
	return &CheckoutVisitUseCase{
		visitRepo: visitRepo,
	}
}

func (uc *CheckoutVisitUseCase) Execute(ctx context.Context, input CheckoutVisitInput) (*CheckoutVisitOutput, error) {
	// 1. Retrieve the existing visit
	visit, err := uc.visitRepo.FindByID(ctx, input.VisitID)
	if err != nil {
		return nil, domain.ErrVisitNotFound
	}
	if visit == nil {
		return nil, domain.ErrVisitNotFound
	}

	// 2. Invariant: only the sales rep who initiated the visit can check out
	if visit.SalesRepID != input.SalesRepID {
		return nil, domain.ErrUnauthorizedVisitAccess
	}

	// 3. Record checkout timestamp
	clientTime := input.CheckoutAtClient
	if clientTime.IsZero() {
		clientTime = time.Now().UTC()
	}

	if err := visit.Checkout(clientTime); err != nil {
		return nil, err
	}

	// 4. Mark synced timestamp
	syncedAt := time.Now().UTC()
	visit.MarkSynced(syncedAt)

	// 5. Persist updated visit
	if err := uc.visitRepo.Save(ctx, visit); err != nil {
		return nil, fmt.Errorf("failed to save checkout: %w", err)
	}

	duration, _ := visit.Duration()

	return &CheckoutVisitOutput{
		VisitID:          visit.ID,
		StoreID:          visit.StoreID,
		SalesRepID:       visit.SalesRepID,
		CheckinAtClient:  visit.CheckinAtClient,
		CheckoutAtClient: *visit.CheckoutAtClient,
		DurationMinutes:  duration.Minutes(),
		SyncedAt:         syncedAt,
	}, nil
}
