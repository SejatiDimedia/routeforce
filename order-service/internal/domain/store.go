package domain

import (
	"errors"
	"strings"
	"time"
)

var (
	ErrStoreNotFound     = errors.New("store not found")
	ErrEmptyStoreName    = errors.New("store name cannot be empty")
	ErrEmptyStoreAddress = errors.New("store address cannot be empty")
)

type Store struct {
	ID                 string     `json:"id"`
	TerritoryID        string     `json:"territory_id"`
	TerritoryName      string     `json:"territory_name,omitempty"`
	AssignedSalesRepID *string    `json:"assigned_sales_rep_id,omitempty"`
	SalesRepName       string     `json:"sales_rep_name,omitempty"`
	Name               string     `json:"name"`
	Address            string     `json:"address"`
	Latitude           float64    `json:"latitude"`
	Longitude          float64    `json:"longitude"`
	CreditLimit        float64    `json:"credit_limit"`
	IsActive           bool       `json:"is_active"`
	VisitedToday       bool       `json:"visited_today"`
	LastVisitedAt      *time.Time `json:"last_visited_at,omitempty"`
	CreatedAt          time.Time  `json:"created_at"`
}

func NewStore(
	id string,
	territoryID string,
	name string,
	address string,
	lat float64,
	lng float64,
	creditLimit float64,
) (*Store, error) {
	if strings.TrimSpace(territoryID) == "" {
		return nil, errors.New("store must belong to a territory")
	}
	if strings.TrimSpace(name) == "" {
		return nil, ErrEmptyStoreName
	}
	if strings.TrimSpace(address) == "" {
		return nil, ErrEmptyStoreAddress
	}

	storeID := id
	if storeID == "" {
		genID, err := GenerateUUIDv4()
		if err != nil {
			return nil, err
		}
		storeID = genID
	}

	return &Store{
		ID:                 storeID,
		TerritoryID:        strings.TrimSpace(territoryID),
		AssignedSalesRepID: nil,
		Name:               strings.TrimSpace(name),
		Address:            strings.TrimSpace(address),
		Latitude:           lat,
		Longitude:          lng,
		CreditLimit:        creditLimit,
		IsActive:           true,
		CreatedAt:          time.Now().UTC(),
	}, nil
}

// Deactivate marks the store as inactive/archived.
func (s *Store) Deactivate() {
	s.IsActive = false
}

// Activate marks the store as active.
func (s *Store) Activate() {
	s.IsActive = true
}

// AssignSalesRep assigns a sales rep to this store, enforcing the domain rule that
// the staff must be a sales_rep and belong to the same territory as the store.
func (s *Store) AssignSalesRep(staff *Staff) error {
	if staff == nil {
		return ErrStaffNotFound
	}
	if staff.Role != RoleSalesRep {
		return ErrInvalidStaffRole
	}
	if staff.TerritoryID == nil || *staff.TerritoryID != s.TerritoryID {
		return ErrTerritoryMismatch
	}

	s.AssignedSalesRepID = &staff.ID
	return nil
}

// UnassignSalesRep clears the assigned sales rep from this store.
func (s *Store) UnassignSalesRep() {
	s.AssignedSalesRepID = nil
}

// UpdateDetails updates store name, address, coordinates, and credit limit.
func (s *Store) UpdateDetails(name, address string, lat, lng, creditLimit float64) error {
	if strings.TrimSpace(name) == "" {
		return ErrEmptyStoreName
	}
	if strings.TrimSpace(address) == "" {
		return ErrEmptyStoreAddress
	}
	if creditLimit < 0 {
		return errors.New("credit limit cannot be negative")
	}

	s.Name = strings.TrimSpace(name)
	s.Address = strings.TrimSpace(address)
	s.Latitude = lat
	s.Longitude = lng
	s.CreditLimit = creditLimit
	return nil
}

// ChangeTerritory updates the store's territory and clears any assigned sales rep if changed.
func (s *Store) ChangeTerritory(territoryID string) error {
	trimmed := strings.TrimSpace(territoryID)
	if trimmed == "" {
		return errors.New("store must belong to a territory")
	}
	if s.TerritoryID != trimmed {
		s.TerritoryID = trimmed
		s.AssignedSalesRepID = nil
	}
	return nil
}

