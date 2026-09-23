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
	ID                 string
	TerritoryID        string
	AssignedSalesRepID *string
	Name               string
	Address            string
	Latitude           float64
	Longitude          float64
	CreditLimit        float64
	CreatedAt          time.Time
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
		CreatedAt:          time.Now().UTC(),
	}, nil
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
