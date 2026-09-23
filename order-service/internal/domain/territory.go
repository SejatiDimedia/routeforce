package domain

import (
	"errors"
	"strings"
	"time"
)

var (
	ErrEmptyTerritoryName = errors.New("territory name cannot be empty")
	ErrTerritoryNotFound  = errors.New("territory not found")
)

type Territory struct {
	ID        string
	Name      string
	CreatedAt time.Time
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
