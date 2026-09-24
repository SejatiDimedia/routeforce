package application

import (
	"context"
	"time"

	"routeforce/order-service/internal/domain"
)

type VisitItemOutput struct {
	ID               string     `json:"id"`
	StoreID          string     `json:"store_id"`
	SalesRepID       string     `json:"sales_rep_id"`
	CheckinAtClient  time.Time  `json:"checkin_at_client"`
	CheckinLat       float64    `json:"checkin_lat"`
	CheckinLng       float64    `json:"checkin_lng"`
	CheckoutAtClient *time.Time `json:"checkout_at_client,omitempty"`
	DurationMinutes  *float64   `json:"duration_minutes,omitempty"`
	SyncedAt         *time.Time `json:"synced_at,omitempty"`
	CreatedAt        time.Time  `json:"created_at"`
}

type GetVisitsUseCase struct {
	visitRepo domain.VisitRepository
}

func NewGetVisitsUseCase(visitRepo domain.VisitRepository) *GetVisitsUseCase {
	return &GetVisitsUseCase{
		visitRepo: visitRepo,
	}
}

func (uc *GetVisitsUseCase) GetTodayVisits(ctx context.Context, salesRepID string) ([]VisitItemOutput, error) {
	now := time.Now().UTC()
	visits, err := uc.visitRepo.FindBySalesRepAndDate(ctx, salesRepID, now)
	if err != nil {
		return nil, err
	}

	result := make([]VisitItemOutput, 0, len(visits))
	for _, v := range visits {
		var durMins *float64
		if v.IsCheckedOut() {
			d, _ := v.Duration()
			mins := d.Minutes()
			durMins = &mins
		}

		result = append(result, VisitItemOutput{
			ID:               v.ID,
			StoreID:          v.StoreID,
			SalesRepID:       v.SalesRepID,
			CheckinAtClient:  v.CheckinAtClient,
			CheckinLat:       v.CheckinLat,
			CheckinLng:       v.CheckinLng,
			CheckoutAtClient: v.CheckoutAtClient,
			DurationMinutes:  durMins,
			SyncedAt:         v.SyncedAt,
			CreatedAt:        v.CreatedAt,
		})
	}

	return result, nil
}

func (uc *GetVisitsUseCase) GetByID(ctx context.Context, visitID string) (*VisitItemOutput, error) {
	v, err := uc.visitRepo.FindByID(ctx, visitID)
	if err != nil {
		return nil, err
	}
	if v == nil {
		return nil, domain.ErrVisitNotFound
	}

	var durMins *float64
	if v.IsCheckedOut() {
		d, _ := v.Duration()
		mins := d.Minutes()
		durMins = &mins
	}

	return &VisitItemOutput{
		ID:               v.ID,
		StoreID:          v.StoreID,
		SalesRepID:       v.SalesRepID,
		CheckinAtClient:  v.CheckinAtClient,
		CheckinLat:       v.CheckinLat,
		CheckinLng:       v.CheckinLng,
		CheckoutAtClient: v.CheckoutAtClient,
		DurationMinutes:  durMins,
		SyncedAt:         v.SyncedAt,
		CreatedAt:        v.CreatedAt,
	}, nil
}
