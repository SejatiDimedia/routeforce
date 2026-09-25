package domain

import "errors"

var (
	ErrWarehouseNotFound      = errors.New("warehouse not found")
	ErrStockNotFound          = errors.New("stock not found for product in warehouse")
	ErrInsufficientStock      = errors.New("insufficient stock")
	ErrReservationNotFound    = errors.New("reservation not found")
	ErrReservationExpired     = errors.New("reservation has expired")
	ErrReservationNotActive   = errors.New("reservation is not active")
	ErrInvalidReservationQty  = errors.New("reservation quantity must be positive")
	ErrInvalidMutationQty     = errors.New("mutation quantity must be positive")
	ErrInvalidMutationType    = errors.New("invalid mutation type")
	ErrLockAcquisitionFailed  = errors.New("failed to acquire distributed lock")
)
