package domain_test

import (
	"testing"

	"routeforce/order-service/internal/domain"
)

func TestNewSyncConflictLog_Success(t *testing.T) {
	log, err := domain.NewSyncConflictLog(
		"conf-1",
		"order",
		"01HZY3K9P2XR8YW3N5G9E7U6Q1",
		"device-xyz",
		domain.ConflictTypeStockMismatch,
		domain.ResolutionManualReview,
	)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}

	if log.ID != "conf-1" {
		t.Errorf("expected ID 'conf-1', got %s", log.ID)
	}
	if log.EntityType != "order" {
		t.Errorf("expected entity type 'order', got %s", log.EntityType)
	}
	if log.EntityID != "01HZY3K9P2XR8YW3N5G9E7U6Q1" {
		t.Errorf("expected entity ID '01HZY3K9P2XR8YW3N5G9E7U6Q1', got %s", log.EntityID)
	}
	if log.DeviceID != "device-xyz" {
		t.Errorf("expected device ID 'device-xyz', got %s", log.DeviceID)
	}
	if log.ConflictType != domain.ConflictTypeStockMismatch {
		t.Errorf("expected conflict type %s, got %s", domain.ConflictTypeStockMismatch, log.ConflictType)
	}
	if log.Resolution != domain.ResolutionManualReview {
		t.Errorf("expected resolution %s, got %s", domain.ResolutionManualReview, log.Resolution)
	}
	if log.CreatedAt.IsZero() {
		t.Errorf("expected non-zero CreatedAt")
	}
}

func TestNewSyncConflictLog_ValidationErrors(t *testing.T) {
	tests := []struct {
		name         string
		id           string
		entityType   string
		entityID     string
		deviceID     string
		conflictType domain.ConflictType
		resolution   domain.ConflictResolution
		expectedErr  error
	}{
		{
			name:         "empty id",
			id:           "",
			entityType:   "order",
			entityID:     "ord-1",
			deviceID:     "dev-1",
			conflictType: domain.ConflictTypeStockMismatch,
			resolution:   domain.ResolutionManualReview,
			expectedErr:  domain.ErrEmptyConflictID,
		},
		{
			name:         "empty entity type",
			id:           "c-1",
			entityType:   "",
			entityID:     "ord-1",
			deviceID:     "dev-1",
			conflictType: domain.ConflictTypeStockMismatch,
			resolution:   domain.ResolutionManualReview,
			expectedErr:  domain.ErrEmptyConflictEntityType,
		},
		{
			name:         "empty entity id",
			id:           "c-1",
			entityType:   "order",
			entityID:     "",
			deviceID:     "dev-1",
			conflictType: domain.ConflictTypeStockMismatch,
			resolution:   domain.ResolutionManualReview,
			expectedErr:  domain.ErrEmptyConflictEntityID,
		},
		{
			name:         "empty device id",
			id:           "c-1",
			entityType:   "order",
			entityID:     "ord-1",
			deviceID:     "",
			conflictType: domain.ConflictTypeStockMismatch,
			resolution:   domain.ResolutionManualReview,
			expectedErr:  domain.ErrEmptyConflictDeviceID,
		},
		{
			name:         "empty conflict type",
			id:           "c-1",
			entityType:   "order",
			entityID:     "ord-1",
			deviceID:     "dev-1",
			conflictType: "",
			resolution:   domain.ResolutionManualReview,
			expectedErr:  domain.ErrEmptyConflictType,
		},
		{
			name:         "empty resolution",
			id:           "c-1",
			entityType:   "order",
			entityID:     "ord-1",
			deviceID:     "dev-1",
			conflictType: domain.ConflictTypeStockMismatch,
			resolution:   "",
			expectedErr:  domain.ErrEmptyConflictResolution,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := domain.NewSyncConflictLog(
				tt.id,
				tt.entityType,
				tt.entityID,
				tt.deviceID,
				tt.conflictType,
				tt.resolution,
			)
			if err == nil {
				t.Fatalf("expected error for %s, got nil", tt.name)
			}
			if tt.expectedErr != nil && err != tt.expectedErr {
				t.Errorf("expected error %v, got %v", tt.expectedErr, err)
			}
		})
	}
}
