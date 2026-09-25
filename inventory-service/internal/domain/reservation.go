package domain

import (
	"errors"
	"strings"
	"time"
)

type ReservationStatus string

const (
	ReservationStatusReserved  ReservationStatus = "reserved"
	ReservationStatusConfirmed ReservationStatus = "confirmed"
	ReservationStatusReleased  ReservationStatus = "released"
	ReservationStatusExpired   ReservationStatus = "expired"
)

func (s ReservationStatus) IsValid() bool {
	switch s {
	case ReservationStatusReserved, ReservationStatusConfirmed, ReservationStatusReleased, ReservationStatusExpired:
		return true
	default:
		return false
	}
}

type StockReservation struct {
	ID               string
	WarehouseStockID string
	OrderID          string
	QtyReserved      float64
	Status           ReservationStatus
	ExpiresAt        time.Time
	CreatedAt        time.Time
	UpdatedAt        time.Time
}

func NewStockReservation(id, warehouseStockID, orderID string, qty float64, expiresAt time.Time) (*StockReservation, error) {
	if strings.TrimSpace(id) == "" {
		return nil, errors.New("reservation ID cannot be empty")
	}
	if strings.TrimSpace(warehouseStockID) == "" {
		return nil, errors.New("warehouse stock ID cannot be empty")
	}
	if strings.TrimSpace(orderID) == "" {
		return nil, errors.New("order ID cannot be empty")
	}
	if qty <= 0 {
		return nil, ErrInvalidReservationQty
	}
	if expiresAt.Before(time.Now().UTC()) {
		return nil, errors.New("expiration time must be in the future")
	}

	now := time.Now().UTC()
	return &StockReservation{
		ID:               id,
		WarehouseStockID: strings.TrimSpace(warehouseStockID),
		OrderID:          strings.TrimSpace(orderID),
		QtyReserved:      qty,
		Status:           ReservationStatusReserved,
		ExpiresAt:        expiresAt,
		CreatedAt:        now,
		UpdatedAt:        now,
	}, nil
}

// IsActive returns true if the reservation is still valid and not expired.
func (r *StockReservation) IsActive(now time.Time) bool {
	return r.Status == ReservationStatusReserved && r.ExpiresAt.After(now)
}

// IsExpired returns true if the reservation has passed its TTL.
func (r *StockReservation) IsExpired(now time.Time) bool {
	return r.Status == ReservationStatusExpired || (r.Status == ReservationStatusReserved && !r.ExpiresAt.After(now))
}

// Confirm changes status to confirmed if still active.
func (r *StockReservation) Confirm(now time.Time) error {
	if r.IsExpired(now) {
		r.Status = ReservationStatusExpired
		r.UpdatedAt = now
		return ErrReservationExpired
	}
	if r.Status != ReservationStatusReserved {
		return ErrReservationNotActive
	}
	r.Status = ReservationStatusConfirmed
	r.UpdatedAt = now
	return nil
}

// Release releases the reservation back to available inventory.
func (r *StockReservation) Release(now time.Time) error {
	if r.Status == ReservationStatusConfirmed {
		return errors.New("cannot release already confirmed reservation")
	}
	r.Status = ReservationStatusReleased
	r.UpdatedAt = now
	return nil
}

// Expire marks the reservation as expired.
func (r *StockReservation) Expire(now time.Time) error {
	r.Status = ReservationStatusExpired
	r.UpdatedAt = now
	return nil
}
