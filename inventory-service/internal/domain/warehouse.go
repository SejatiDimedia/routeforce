package domain

import (
	"errors"
	"strings"
	"time"
)

type Warehouse struct {
	ID          string
	Name        string
	TerritoryID string
	CreatedAt   time.Time
}

func NewWarehouse(id, name, territoryID string) (*Warehouse, error) {
	if strings.TrimSpace(id) == "" {
		return nil, errors.New("warehouse ID cannot be empty")
	}
	if strings.TrimSpace(name) == "" {
		return nil, errors.New("warehouse name cannot be empty")
	}
	if strings.TrimSpace(territoryID) == "" {
		return nil, errors.New("warehouse territory ID cannot be empty")
	}

	return &Warehouse{
		ID:          id,
		Name:        strings.TrimSpace(name),
		TerritoryID: strings.TrimSpace(territoryID),
		CreatedAt:   time.Now().UTC(),
	}, nil
}
