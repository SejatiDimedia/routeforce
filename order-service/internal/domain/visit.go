package domain

import (
	"errors"
	"fmt"
	"math"
	"strings"
	"time"
)

var (
	ErrEmptyVisitID            = errors.New("visit_id cannot be empty")
	ErrEmptyVisitStoreID       = errors.New("store_id cannot be empty")
	ErrEmptyVisitSalesRepID    = errors.New("sales_rep_id cannot be empty")
	ErrInvalidCoordinates      = errors.New("invalid coordinates: latitude must be between -90 and 90, longitude between -180 and 180")
	ErrInvalidCheckinTime      = errors.New("checkin_at_client cannot be zero")
	ErrInvalidCheckoutTime     = errors.New("checkout_at_client cannot be earlier than checkin_at_client")
	ErrVisitAlreadyCheckedOut  = errors.New("visit is already checked out")
	ErrVisitNotCheckedOut      = errors.New("visit has not been checked out yet")
	ErrVisitNotFound           = errors.New("visit not found")
	ErrUnauthorizedVisitAccess = errors.New("unauthorized: visit belongs to a different sales rep")
)

// Visit represents a sales representative's physical visit to a store/outlet.
type Visit struct {
	ID               string     // ULID varchar(26)
	StoreID          string     // UUID of the visited store
	SalesRepID       string     // UUID of the sales rep
	CheckinAtClient  time.Time  // Timestamp recorded on device upon arrival
	CheckinLat       float64    // Latitude recorded on device
	CheckinLng       float64    // Longitude recorded on device
	CheckoutAtClient *time.Time // Timestamp recorded on device upon departure (nullable)
	SyncedAt         *time.Time // Server timestamp when the record was received/synced
	CreatedAt        time.Time  // Server record creation timestamp
}

// NewVisit creates a new Visit aggregate root with domain validation and ULID assignment.
func NewVisit(
	id string,
	storeID string,
	salesRepID string,
	checkinAtClient time.Time,
	lat float64,
	lng float64,
) (*Visit, error) {
	if strings.TrimSpace(storeID) == "" {
		return nil, ErrEmptyVisitStoreID
	}
	if strings.TrimSpace(salesRepID) == "" {
		return nil, ErrEmptyVisitSalesRepID
	}
	if lat < -90.0 || lat > 90.0 || lng < -180.0 || lng > 180.0 {
		return nil, ErrInvalidCoordinates
	}
	if checkinAtClient.IsZero() {
		return nil, ErrInvalidCheckinTime
	}

	visitID := strings.TrimSpace(id)
	if visitID == "" {
		generatedID, err := GenerateULID()
		if err != nil {
			return nil, fmt.Errorf("failed to generate visit ULID: %w", err)
		}
		visitID = generatedID
	}

	return &Visit{
		ID:              visitID,
		StoreID:         strings.TrimSpace(storeID),
		SalesRepID:      strings.TrimSpace(salesRepID),
		CheckinAtClient: checkinAtClient,
		CheckinLat:      lat,
		CheckinLng:      lng,
		CheckoutAtClient: nil,
		SyncedAt:        nil,
		CreatedAt:       time.Now().UTC(),
	}, nil
}

// Checkout records the checkout time for this visit.
func (v *Visit) Checkout(checkoutAtClient time.Time) error {
	if v.CheckoutAtClient != nil {
		return ErrVisitAlreadyCheckedOut
	}
	if checkoutAtClient.Before(v.CheckinAtClient) {
		return ErrInvalidCheckoutTime
	}

	checkoutTime := checkoutAtClient
	v.CheckoutAtClient = &checkoutTime
	return nil
}

// MarkSynced sets the server synchronization timestamp.
func (v *Visit) MarkSynced(syncedAt time.Time) {
	v.SyncedAt = &syncedAt
}

// IsCheckedOut checks if the visit has been finalized with a checkout timestamp.
func (v *Visit) IsCheckedOut() bool {
	return v.CheckoutAtClient != nil
}

// Duration returns the total visit duration if checkout has occurred.
func (v *Visit) Duration() (time.Duration, error) {
	if v.CheckoutAtClient == nil {
		return 0, ErrVisitNotCheckedOut
	}
	return v.CheckoutAtClient.Sub(v.CheckinAtClient), nil
}

// CalculateDistance calculates the Haversine distance in meters between two GPS coordinates.
func CalculateDistance(lat1, lon1, lat2, lon2 float64) float64 {
	const earthRadiusMeters = 6371000.0

	dLat := (lat2 - lat1) * (math.Pi / 180.0)
	dLon := (lon2 - lon1) * (math.Pi / 180.0)

	rLat1 := lat1 * (math.Pi / 180.0)
	rLat2 := lat2 * (math.Pi / 180.0)

	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(rLat1)*math.Cos(rLat2)*
			math.Sin(dLon/2)*math.Sin(dLon/2)

	c := 2 * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))

	return earthRadiusMeters * c
}
