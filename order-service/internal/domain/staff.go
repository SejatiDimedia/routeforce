package domain

import (
	"errors"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

var (
	ErrStaffNotFound        = errors.New("staff not found")
	ErrInvalidEmail         = errors.New("invalid email address")
	ErrEmptyPassword        = errors.New("password cannot be empty")
	ErrInvalidCredentials    = errors.New("invalid email or password")
	ErrInvalidStaffRole     = errors.New("staff does not have the required role")
	ErrTerritoryMismatch    = errors.New("staff territory does not match store territory")
	ErrUnauthorized         = errors.New("unauthorized")
	ErrForbidden            = errors.New("forbidden: insufficient permissions")
)

type StaffRole string

const (
	RoleSalesRep       StaffRole = "sales_rep"
	RoleWarehouseStaff StaffRole = "warehouse_staff"
	RoleSupervisor     StaffRole = "supervisor"
	RoleOwner          StaffRole = "owner"
)

func (r StaffRole) IsValid() bool {
	switch r {
	case RoleSalesRep, RoleWarehouseStaff, RoleSupervisor, RoleOwner:
		return true
	default:
		return false
	}
}

type Staff struct {
	ID           string
	TerritoryID  *string
	Name         string
	Email        string
	PasswordHash string
	Role         StaffRole
	CreatedAt    time.Time
}

func NewStaff(
	id string,
	territoryID *string,
	name string,
	email string,
	password string,
	role StaffRole,
) (*Staff, error) {
	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	if cleanEmail == "" || !strings.Contains(cleanEmail, "@") {
		return nil, ErrInvalidEmail
	}
	if !role.IsValid() {
		return nil, ErrInvalidStaffRole
	}
	if strings.TrimSpace(password) == "" {
		return nil, ErrEmptyPassword
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	staffID := id
	if staffID == "" {
		genID, err := GenerateUUIDv4()
		if err != nil {
			return nil, err
		}
		staffID = genID
	}

	return &Staff{
		ID:           staffID,
		TerritoryID:  territoryID,
		Name:         strings.TrimSpace(name),
		Email:        cleanEmail,
		PasswordHash: string(hash),
		Role:         role,
		CreatedAt:    time.Now().UTC(),
	}, nil
}

// VerifyPassword checks if the provided plaintext password matches the bcrypt hash.
func (s *Staff) VerifyPassword(plaintextPassword string) bool {
	err := bcrypt.CompareHashAndPassword([]byte(s.PasswordHash), []byte(plaintextPassword))
	return err == nil
}
