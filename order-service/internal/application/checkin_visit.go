package application

import (
	"context"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"
)

type CheckinVisitInput struct {
	VisitID         string    `json:"id"`
	StoreID         string    `json:"store_id"`
	SalesRepID      string    `json:"sales_rep_id"`
	CheckinAtClient time.Time `json:"checkin_at_client"`
	CheckinLat      float64   `json:"checkin_lat"`
	CheckinLng      float64   `json:"checkin_lng"`
}

type CheckinVisitOutput struct {
	VisitID         string    `json:"id"`
	StoreID         string    `json:"store_id"`
	SalesRepID      string    `json:"sales_rep_id"`
	CheckinAtClient time.Time `json:"checkin_at_client"`
	CheckinLat      float64   `json:"checkin_lat"`
	CheckinLng      float64   `json:"checkin_lng"`
	DistanceMeters  float64   `json:"distance_meters"`
	SyncedAt        time.Time `json:"synced_at"`
}

type CheckinVisitUseCase struct {
	visitRepo domain.VisitRepository
	storeRepo domain.StoreRepository
}

func NewCheckinVisitUseCase(
	visitRepo domain.VisitRepository,
	storeRepo domain.StoreRepository,
) *CheckinVisitUseCase {
	return &CheckinVisitUseCase{
		visitRepo: visitRepo,
		storeRepo: storeRepo,
	}
}

func (uc *CheckinVisitUseCase) Execute(ctx context.Context, input CheckinVisitInput) (*CheckinVisitOutput, error) {
	// 1. Verify store exists
	store, err := uc.storeRepo.FindByID(ctx, input.StoreID)
	if err != nil {
		return nil, fmt.Errorf("failed to find store: %w", err)
	}

	// 2. Calculate distance from store registered coordinates (if available)
	var distanceMeters float64
	if store.Latitude != 0 || store.Longitude != 0 {
		distanceMeters = domain.CalculateDistance(store.Latitude, store.Longitude, input.CheckinLat, input.CheckinLng)
	}


	// 3. Instantiate Domain Visit entity
	clientTime := input.CheckinAtClient
	if clientTime.IsZero() {
		clientTime = time.Now().UTC()
	}

	visit, err := domain.NewVisit(
		input.VisitID,
		input.StoreID,
		input.SalesRepID,
		clientTime,
		input.CheckinLat,
		input.CheckinLng,
	)
	if err != nil {
		return nil, err
	}

	// 4. Mark synced timestamp
	syncedAt := time.Now().UTC()
	visit.MarkSynced(syncedAt)

	// 5. Persist visit record
	if err := uc.visitRepo.Save(ctx, visit); err != nil {
		return nil, fmt.Errorf("failed to save visit: %w", err)
	}

	return &CheckinVisitOutput{
		VisitID:         visit.ID,
		StoreID:         visit.StoreID,
		SalesRepID:      visit.SalesRepID,
		CheckinAtClient: visit.CheckinAtClient,
		CheckinLat:      visit.CheckinLat,
		CheckinLng:      visit.CheckinLng,
		DistanceMeters:  distanceMeters,
		SyncedAt:        syncedAt,
	}, nil
}
