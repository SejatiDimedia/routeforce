package application

import (
	"context"
	"strings"
	"time"

	"routeforce/order-service/internal/domain"
)

type LoginInput struct {
	Email    string
	Password string
}

type LoginOutput struct {
	Token       string
	StaffID     string
	Name        string
	Email       string
	Role        string
	TerritoryID *string
}

type LoginUseCase struct {
	staffRepo     domain.StaffRepository
	tokenProvider domain.TokenProvider
	tokenTTL      time.Duration
}

func NewLoginUseCase(
	staffRepo domain.StaffRepository,
	tokenProvider domain.TokenProvider,
	tokenTTL time.Duration,
) *LoginUseCase {
	if tokenTTL == 0 {
		tokenTTL = 24 * time.Hour
	}
	return &LoginUseCase{
		staffRepo:     staffRepo,
		tokenProvider: tokenProvider,
		tokenTTL:      tokenTTL,
	}
}

func (uc *LoginUseCase) Execute(ctx context.Context, input LoginInput) (*LoginOutput, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))
	password := input.Password

	if email == "" || password == "" {
		return nil, domain.ErrInvalidCredentials
	}

	staff, err := uc.staffRepo.FindByEmail(ctx, email)
	if err != nil {
		// Use generic error to prevent account enumeration
		return nil, domain.ErrInvalidCredentials
	}

	if !staff.VerifyPassword(password) {
		return nil, domain.ErrInvalidCredentials
	}

	token, err := uc.tokenProvider.GenerateToken(staff, uc.tokenTTL)
	if err != nil {
		return nil, err
	}

	return &LoginOutput{
		Token:       token,
		StaffID:     staff.ID,
		Name:        staff.Name,
		Email:       staff.Email,
		Role:        string(staff.Role),
		TerritoryID: staff.TerritoryID,
	}, nil
}
