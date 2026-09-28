package domain

import (
	"errors"
	"strings"
	"time"
)

var (
	ErrEmptyTerritoryName     = errors.New("territory name cannot be empty")
	ErrTerritoryNotFound      = errors.New("territory not found")
	ErrTerritoryInUse         = errors.New("cannot delete territory: active stores, staff, or warehouses are assigned to it")
	ErrDuplicateTerritoryName = errors.New("territory with this name already exists")
)

type Territory struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"created_at"`
}

type TerritoryWithStats struct {
	ID              string    `json:"id"`
	Name            string    `json:"name"`
	CreatedAt       time.Time `json:"created_at"`
	TotalStores     int       `json:"total_stores"`
	TotalSalesReps  int       `json:"total_sales_reps"`
	TotalWarehouses int       `json:"total_warehouses"`
}

func NewTerritory(id, name string) (*Territory, error) {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		return nil, ErrEmptyTerritoryName
	}

	territoryID := id
	if territoryID == "" {
		genID, err := GenerateUUIDv4()
		if err != nil {
			return nil, err
		}
		territoryID = genID
	}

	return &Territory{
		ID:        territoryID,
		Name:      cleanName,
		CreatedAt: time.Now().UTC(),
	}, nil
}

func (t *Territory) Rename(name string) error {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		return ErrEmptyTerritoryName
	}
	t.Name = cleanName
	return nil
}
