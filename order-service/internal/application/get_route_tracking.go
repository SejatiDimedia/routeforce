package application

import (
	"context"
	"fmt"
	"math"
	"time"

	"routeforce/order-service/internal/domain"
)

// GetRouteTrackingUseCase computes the planned vs actual route tracking and geofence compliance.
type GetRouteTrackingUseCase struct {
	staffRepo     domain.StaffRepository
	territoryRepo domain.TerritoryRepository
	storeRepo     domain.StoreRepository
	visitRepo     domain.VisitRepository
}

// NewGetRouteTrackingUseCase constructs a new GetRouteTrackingUseCase.
func NewGetRouteTrackingUseCase(
	staffRepo domain.StaffRepository,
	territoryRepo domain.TerritoryRepository,
	storeRepo domain.StoreRepository,
	visitRepo domain.VisitRepository,
) *GetRouteTrackingUseCase {
	return &GetRouteTrackingUseCase{
		staffRepo:     staffRepo,
		territoryRepo: territoryRepo,
		storeRepo:     storeRepo,
		visitRepo:     visitRepo,
	}
}

// Execute aggregates route stores, check-ins, and evaluates geofence compliance against threshold.
func (uc *GetRouteTrackingUseCase) Execute(
	ctx context.Context,
	salesRepID string,
	date time.Time,
	geofenceThresholdMeters float64,
) (*domain.RouteTrackingResult, error) {
	if geofenceThresholdMeters <= 0 {
		geofenceThresholdMeters = 100.0 // Default 100 meters tolerance
	}

	// 1. Fetch Sales Rep details
	staff, err := uc.staffRepo.FindByID(ctx, salesRepID)
	if err != nil {
		return nil, fmt.Errorf("sales rep not found: %w", err)
	}

	territoryName := "-"
	if staff.TerritoryID != nil && *staff.TerritoryID != "" {
		if t, err := uc.territoryRepo.FindByID(ctx, *staff.TerritoryID); err == nil && t != nil {
			territoryName = t.Name
		}
	}

	// 2. Fetch assigned route stores
	stores, err := uc.storeRepo.FindBySalesRepID(ctx, salesRepID)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch assigned stores: %w", err)
	}

	// 3. Fetch visits on given date
	visits, err := uc.visitRepo.FindBySalesRepAndDate(ctx, salesRepID, date)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch visits: %w", err)
	}

	// Index visits by storeID (retaining latest visit if multiple check-ins occurred)
	visitsByStore := make(map[string]*domain.Visit)
	for _, v := range visits {
		if existing, exists := visitsByStore[v.StoreID]; !exists || v.CheckinAtClient.After(existing.CheckinAtClient) {
			visitsByStore[v.StoreID] = v
		}
	}

	// 4. Compute store tracking items and geofence metrics
	var items []domain.RouteStoreItem
	var totalKm float64
	var prevLat, prevLng float64
	hasPrevCoord := false

	visitedCount := 0
	inProgressCount := 0
	pendingCount := 0
	geofenceViolationsCount := 0

	for idx, store := range stores {
		item := domain.RouteStoreItem{
			Sequence:        idx + 1,
			StoreID:         store.ID,
			StoreName:       store.Name,
			Address:         store.Address,
			StoreLat:        store.Latitude,
			StoreLng:        store.Longitude,
			Status:          "pending",
			IsGeofenceValid: true,
		}

		// Calculate incremental route distance between consecutive stores
		if hasPrevCoord && (store.Latitude != 0 || store.Longitude != 0) {
			distMeters := domain.CalculateDistance(prevLat, prevLng, store.Latitude, store.Longitude)
			totalKm += distMeters / 1000.0
		}
		if store.Latitude != 0 || store.Longitude != 0 {
			prevLat = store.Latitude
			prevLng = store.Longitude
			hasPrevCoord = true
		}

		// Match with visit if sales rep checked in
		if v, found := visitsByStore[store.ID]; found {
			item.VisitID = v.ID
			item.CheckinTime = &v.CheckinAtClient
			item.CheckinLat = v.CheckinLat
			item.CheckinLng = v.CheckinLng

			if v.CheckoutAtClient != nil {
				item.CheckoutTime = v.CheckoutAtClient
				item.Status = "completed"
				item.DurationMinutes = int(v.CheckoutAtClient.Sub(v.CheckinAtClient).Minutes())
				visitedCount++
			} else {
				item.Status = "in_progress"
				item.DurationMinutes = int(time.Since(v.CheckinAtClient).Minutes())
				inProgressCount++
			}

			// Geofence calculation (distance between store GPS and check-in GPS)
			if store.Latitude != 0 && store.Longitude != 0 && v.CheckinLat != 0 && v.CheckinLng != 0 {
				dist := domain.CalculateDistance(store.Latitude, store.Longitude, v.CheckinLat, v.CheckinLng)
				item.DistanceMeters = math.Round(dist*10) / 10
				if dist > geofenceThresholdMeters {
					item.IsGeofenceValid = false
					geofenceViolationsCount++
				}
			}
		} else {
			pendingCount++
		}

		items = append(items, item)
	}

	complianceRate := 0.0
	if len(stores) > 0 {
		complianceRate = math.Round((float64(visitedCount)/float64(len(stores)))*1000) / 10
	}

	result := &domain.RouteTrackingResult{
		Date: date.Format("2006-01-02"),
		Summary: domain.RouteTrackingSummary{
			TotalStores:             len(stores),
			VisitedStores:           visitedCount,
			PendingStores:           pendingCount,
			InProgressStores:        inProgressCount,
			ComplianceRatePercent:   complianceRate,
			GeofenceViolationsCount: geofenceViolationsCount,
			TotalEstimatedKm:        math.Round(totalKm*10) / 10,
		},
		Stores: items,
	}
	result.SalesRep.ID = staff.ID
	result.SalesRep.Name = staff.Name
	result.SalesRep.Email = staff.Email
	result.SalesRep.TerritoryName = territoryName

	return result, nil
}
