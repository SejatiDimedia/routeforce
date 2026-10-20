package http

import (
	"strings"

	"github.com/gofiber/fiber/v2"
	"go.opentelemetry.io/otel/trace"

	"routeforce/order-service/internal/domain"
)

const claimsContextKey = "routeforce_auth_claims"

// GetClaims mengambil TokenClaims dari Fiber Context Locals.
func GetClaims(c *fiber.Ctx) (*domain.TokenClaims, bool) {
	claims, ok := c.Locals(claimsContextKey).(*domain.TokenClaims)
	return claims, ok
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
