package jwt

import (
	"errors"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"

	"routeforce/order-service/internal/domain"
)

var (
	ErrInvalidToken = errors.New("invalid or expired authentication token")
)

type CustomClaims struct {
	StaffID     string  `json:"staff_id"`
	Email       string  `json:"email"`
	Name        string  `json:"name"`
	Role        string  `json:"role"`
	TerritoryID *string `json:"territory_id,omitempty"`
	jwt.RegisteredClaims
}

type TokenService struct {
	secretKey []byte
}

func NewTokenService(secretKey string) *TokenService {
	if secretKey == "" {
		secretKey = "routeforce-super-secret-jwt-key-for-development"
	}
	return &TokenService{
		secretKey: []byte(secretKey),
	}
}

// GenerateToken creates a signed JWT string containing staff claims.
func (s *TokenService) GenerateToken(staff *domain.Staff, ttl time.Duration) (string, error) {
	now := time.Now().UTC()
	claims := CustomClaims{
		StaffID:     staff.ID,
		Email:       staff.Email,
		Name:        staff.Name,
		Role:        string(staff.Role),
		TerritoryID: staff.TerritoryID,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   staff.ID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(ttl)),
			Issuer:    "routeforce",
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signedToken, err := token.SignedString(s.secretKey)
	if err != nil {
		return "", fmt.Errorf("failed to sign jwt token: %w", err)
	}

	return signedToken, nil
}

// ValidateToken parses and verifies the signature and validity of the token.
func (s *TokenService) ValidateToken(tokenString string) (*domain.TokenClaims, error) {
	token, err := jwt.ParseWithClaims(tokenString, &CustomClaims{}, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
		}
		return s.secretKey, nil
	})

	if err != nil || !token.Valid {
		return nil, ErrInvalidToken
	}

	claims, ok := token.Claims.(*CustomClaims)
	if !ok {
		return nil, ErrInvalidToken
	}

	return &domain.TokenClaims{
		StaffID:     claims.StaffID,
		Email:       claims.Email,
		Name:        claims.Name,
		Role:        domain.StaffRole(claims.Role),
		TerritoryID: claims.TerritoryID,
	}, nil
}
