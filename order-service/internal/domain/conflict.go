package domain

import (
	"errors"
	"strings"
	"time"
)

var (
	ErrEmptyConflictID         = errors.New("conflict id cannot be empty")
	ErrEmptyConflictEntityType = errors.New("conflict entity_type cannot be empty")
	ErrEmptyConflictEntityID   = errors.New("conflict entity_id cannot be empty")
	ErrEmptyConflictDeviceID   = errors.New("conflict device_id cannot be empty")
	ErrEmptyConflictType       = errors.New("conflict_type cannot be empty")
	ErrEmptyConflictResolution = errors.New("conflict resolution cannot be empty")
)

type ConflictType string

const (
	ConflictTypeDuplicateLocalID ConflictType = "duplicate_local_id"
	ConflictTypeStockMismatch    ConflictType = "stock_mismatch"
	ConflictTypeStoreMismatch    ConflictType = "store_mismatch"
)

type ConflictResolution string

const (
	ResolutionLastWriteWins ConflictResolution = "last_write_wins"
	ResolutionManualReview  ConflictResolution = "manual_review"
	ResolutionRejected      ConflictResolution = "rejected"
)

type SyncConflictLog struct {
	ID           string
	EntityType   string
	EntityID     string
	DeviceID     string
	ConflictType ConflictType
	Resolution   ConflictResolution
	CreatedAt    time.Time
}

func NewSyncConflictLog(
	id string,
	entityType string,
	entityID string,
	deviceID string,
	conflictType ConflictType,
	resolution ConflictResolution,
) (*SyncConflictLog, error) {
	if strings.TrimSpace(id) == "" {
		return nil, ErrEmptyConflictID
	}
	if strings.TrimSpace(entityType) == "" {
		return nil, ErrEmptyConflictEntityType
	}
	if strings.TrimSpace(entityID) == "" {
		return nil, ErrEmptyConflictEntityID
	}
	if strings.TrimSpace(deviceID) == "" {
		return nil, ErrEmptyConflictDeviceID
	}
	if strings.TrimSpace(string(conflictType)) == "" {
		return nil, ErrEmptyConflictType
	}
	if strings.TrimSpace(string(resolution)) == "" {
		return nil, ErrEmptyConflictResolution
	}

	return &SyncConflictLog{
		ID:           strings.TrimSpace(id),
		EntityType:   strings.TrimSpace(entityType),
		EntityID:     strings.TrimSpace(entityID),
		DeviceID:     strings.TrimSpace(deviceID),
		ConflictType: conflictType,
		Resolution:   resolution,
		CreatedAt:    time.Now().UTC(),
	}, nil
}
