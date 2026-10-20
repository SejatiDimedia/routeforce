package http

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"
	"go.opentelemetry.io/otel/trace"

	"routeforce/order-service/internal/domain"
)

const claimsContextKey = "routeforce_auth_claims"

// GetClaims mengambil TokenClaims dari Fiber Context Locals.
func GetClaims(target any) (*domain.TokenClaims, bool) {
	switch v := target.(type) {
	case *fiber.Ctx:
		claims, ok := v.Locals(string(claimsContextKey)).(*domain.TokenClaims)
		return claims, ok
	case context.Context:
		claims, ok := v.Value(claimsContextKey).(*domain.TokenClaims)
		return claims, ok
	default:
		return nil, false
	}
}

// AuthMiddleware memvalidasi JWT Bearer token dan menyimpannya di c.Locals.
func AuthMiddleware(tokenProvider domain.TokenProvider) fiber.Handler {
	return func(c *fiber.Ctx) error {
		authHeader := c.Get("Authorization")
		if authHeader == "" {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "missing authorization header",
			})
		}

		parts := strings.SplitN(authHeader, " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "invalid authorization format, expected Bearer <token>",
			})
		}

		tokenStr := strings.TrimSpace(parts[1])
		claims, err := tokenProvider.ValidateToken(tokenStr)
		if err != nil {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "invalid or expired token",
			})
		}

		// Simpan claims di context Fiber untuk dibaca oleh RequireRole atau handler
		c.Locals(claimsContextKey, claims)
		return c.Next()
	}
}

// RequireRole memeriksa Role-Based Access Control (RBAC). Return 403 Forbidden jika role tidak sesuai.
func RequireRole(allowedRoles ...domain.StaffRole) fiber.Handler {
	return func(c *fiber.Ctx) error {
		claims, ok := GetClaims(c)
		if !ok || claims == nil {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "unauthorized",
			})
		}

		isAllowed := false
		for _, role := range allowedRoles {
			if claims.Role == role {
				isAllowed = true
				break
			}
		}

		if !isAllowed {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "forbidden: insufficient permissions for this resource",
			})
		}

		return c.Next()
	}
}

// TraceIDMiddleware menyematkan header respons X-Trace-Id dari OpenTelemetry span aktif.
func TraceIDMiddleware() fiber.Handler {
	return func(c *fiber.Ctx) error {
		err := c.Next()

		span := trace.SpanFromContext(c.UserContext())
		if span.SpanContext().IsValid() {
			c.Set("X-Trace-Id", span.SpanContext().TraceID().String())
		}

		return err
	}
}

// Helper sementara untuk file handler lama yang belum dimigrasi (akan dihapus setelah semua handler migrasi).
func respondJSON(w http.ResponseWriter, statusCode int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	_ = json.NewEncoder(w).Encode(data)
}
