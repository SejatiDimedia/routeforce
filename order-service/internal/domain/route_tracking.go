package domain

import "time"

// RouteTrackingSummary represents the aggregated metrics for a sales rep's daily route.
type RouteTrackingSummary struct {
	TotalStores             int     `json:"total_stores"`
	VisitedStores           int     `json:"visited_stores"`
	PendingStores           int     `json:"pending_stores"`
	InProgressStores        int     `json:"in_progress_stores"`
	ComplianceRatePercent   float64 `json:"compliance_rate_percent"`
	GeofenceViolationsCount int     `json:"geofence_violations_count"`
	TotalEstimatedKm        float64 `json:"total_estimated_km"`
}

// RouteStoreItem represents a store in the sales rep's planned/visited route.
type RouteStoreItem struct {
	Sequence        int        `json:"sequence"`
	StoreID         string     `json:"store_id"`
	StoreName       string     `json:"store_name"`
	Address         string     `json:"address"`
	StoreLat        float64    `json:"store_lat"`
	StoreLng        float64    `json:"store_lng"`
	Status          string     `json:"status"` // "completed", "in_progress", "pending"
	VisitID         string     `json:"visit_id,omitempty"`
	CheckinTime     *time.Time `json:"checkin_time,omitempty"`
	CheckoutTime    *time.Time `json:"checkout_time,omitempty"`
	DurationMinutes int        `json:"duration_minutes,omitempty"`
	CheckinLat      float64    `json:"checkin_lat,omitempty"`
	CheckinLng      float64    `json:"checkin_lng,omitempty"`
	DistanceMeters  float64    `json:"distance_meters"`
	IsGeofenceValid bool       `json:"is_geofence_valid"`
}

// RouteTrackingResult represents the complete tracking response for a sales rep on a given date.
type RouteTrackingResult struct {
	SalesRep struct {
		ID            string `json:"id"`
		Name          string `json:"name"`
		Email         string `json:"email"`
		TerritoryName string `json:"territory_name"`
	} `json:"sales_rep"`
	Date    string               `json:"date"`
	Summary RouteTrackingSummary `json:"summary"`
	Stores  []RouteStoreItem     `json:"stores"`
}
