package application_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type MockStaffRepository struct {
	FindByEmailFunc func(ctx context.Context, email string) (*domain.Staff, error)
	FindByIDFunc    func(ctx context.Context, id string) (*domain.Staff, error)
	SaveFunc        func(ctx context.Context, staff *domain.Staff) error
}

func (m *MockStaffRepository) FindByEmail(ctx context.Context, email string) (*domain.Staff, error) {
	if m.FindByEmailFunc != nil {
		return m.FindByEmailFunc(ctx, email)
	}
	return nil, domain.ErrStaffNotFound
}

func (m *MockStaffRepository) FindByID(ctx context.Context, id string) (*domain.Staff, error) {
	if m.FindByIDFunc != nil {
		return m.FindByIDFunc(ctx, id)
	}
	return nil, domain.ErrStaffNotFound
}

func (m *MockStaffRepository) FindAll(ctx context.Context) ([]*domain.Staff, error) {
	return nil, nil
}

func (m *MockStaffRepository) FindByRole(ctx context.Context, role domain.StaffRole) ([]*domain.Staff, error) {
	return nil, nil
}

func (m *MockStaffRepository) Save(ctx context.Context, staff *domain.Staff) error {
	if m.SaveFunc != nil {
		return m.SaveFunc(ctx, staff)
	}
	return nil
}

type MockTokenProvider struct {
	GenerateTokenFunc func(staff *domain.Staff, ttl time.Duration) (string, error)
	ValidateTokenFunc func(tokenString string) (*domain.TokenClaims, error)
}

func (m *MockTokenProvider) GenerateToken(staff *domain.Staff, ttl time.Duration) (string, error) {
	if m.GenerateTokenFunc != nil {
		return m.GenerateTokenFunc(staff, ttl)
	}
	return "mock.jwt.token", nil
}

func (m *MockTokenProvider) ValidateToken(tokenString string) (*domain.TokenClaims, error) {
	if m.ValidateTokenFunc != nil {
		return m.ValidateTokenFunc(tokenString)
	}
	return nil, nil
}

// Test 1: Happy Path Login
func TestLogin_Success(t *testing.T) {
	// Arrange
	territoryID := "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"
	staff, err := domain.NewStaff(
		"b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
		&territoryID,
		"Budi Sales",
		"budi@routeforce.local",
		"Password123!",
		domain.RoleSalesRep,
	)
	if err != nil {
		t.Fatalf("failed to setup staff: %v", err)
	}

	mockStaffRepo := &MockStaffRepository{
		FindByEmailFunc: func(ctx context.Context, email string) (*domain.Staff, error) {
			if email == "budi@routeforce.local" {
				return staff, nil
			}
			return nil, domain.ErrStaffNotFound
		},
	}
	mockTokenProvider := &MockTokenProvider{
		GenerateTokenFunc: func(s *domain.Staff, ttl time.Duration) (string, error) {
			return "jwt.signed.token", nil
		},
	}

	loginUC := application.NewLoginUseCase(mockStaffRepo, mockTokenProvider, 24*time.Hour)

	// Act
	result, err := loginUC.Execute(context.Background(), application.LoginInput{
		Email:    "budi@routeforce.local",
		Password: "Password123!",
	})

	// Assert
	if err != nil {
		t.Fatalf("expected successful login, got error: %v", err)
	}
	if result == nil {
		t.Fatal("expected login output, got nil")
	}
	if result.Token != "jwt.signed.token" {
		t.Errorf("expected token 'jwt.signed.token', got '%s'", result.Token)
	}
	if result.Role != "sales_rep" {
		t.Errorf("expected role 'sales_rep', got '%s'", result.Role)
	}
	if result.StaffID != staff.ID {
		t.Errorf("expected staff ID '%s', got '%s'", staff.ID, result.StaffID)
	}
}

// Test 2: Wrong Password
func TestLogin_InvalidCredentials_WrongPassword(t *testing.T) {
	// Arrange
	staff, _ := domain.NewStaff(
		"b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
		nil,
		"Supervisor",
		"supervisor@routeforce.local",
		"CorrectPassword!",
		domain.RoleSupervisor,
	)
	mockStaffRepo := &MockStaffRepository{
		FindByEmailFunc: func(ctx context.Context, email string) (*domain.Staff, error) {
			return staff, nil
		},
	}
	mockTokenProvider := &MockTokenProvider{}
	loginUC := application.NewLoginUseCase(mockStaffRepo, mockTokenProvider, 24*time.Hour)

	// Act
	result, err := loginUC.Execute(context.Background(), application.LoginInput{
		Email:    "supervisor@routeforce.local",
		Password: "WrongPassword!",
	})

	// Assert
	if err == nil {
		t.Fatal("expected error on wrong password, got nil")
	}
	if !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Errorf("expected ErrInvalidCredentials, got %v", err)
	}
	if result != nil {
		t.Errorf("expected nil result, got %v", result)
	}
}

// Test 3: Email Not Found
func TestLogin_InvalidCredentials_EmailNotFound(t *testing.T) {
	// Arrange
	mockStaffRepo := &MockStaffRepository{
		FindByEmailFunc: func(ctx context.Context, email string) (*domain.Staff, error) {
			return nil, domain.ErrStaffNotFound
		},
	}
	mockTokenProvider := &MockTokenProvider{}
	loginUC := application.NewLoginUseCase(mockStaffRepo, mockTokenProvider, 24*time.Hour)

	// Act
	result, err := loginUC.Execute(context.Background(), application.LoginInput{
		Email:    "nonexistent@routeforce.local",
		Password: "Password123!",
	})

	// Assert
	if err == nil {
		t.Fatal("expected error on nonexistent email, got nil")
	}
	if !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Errorf("expected ErrInvalidCredentials, got %v", err)
	}
	if result != nil {
		t.Errorf("expected nil result, got %v", result)
	}
}

// Test 4: Empty Fields
func TestLogin_EmptyFields(t *testing.T) {
	// Arrange
	mockStaffRepo := &MockStaffRepository{}
	mockTokenProvider := &MockTokenProvider{}
	loginUC := application.NewLoginUseCase(mockStaffRepo, mockTokenProvider, 24*time.Hour)

	// Act
	_, err := loginUC.Execute(context.Background(), application.LoginInput{
		Email:    "",
		Password: "",
	})

	// Assert
	if err == nil {
		t.Fatal("expected error on empty fields, got nil")
	}
	if !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Errorf("expected ErrInvalidCredentials, got %v", err)
	}
}
