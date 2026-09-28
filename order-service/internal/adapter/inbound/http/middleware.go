package http

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/propagation"
	semconv "go.opentelemetry.io/otel/semconv/v1.26.0"
	"go.opentelemetry.io/otel/trace"

	"routeforce/order-service/internal/domain"
)

type contextKey string

const claimsContextKey contextKey = "routeforce_auth_claims"

// GetClaims retrieves TokenClaims from request context.
func GetClaims(ctx context.Context) (*domain.TokenClaims, bool) {
	claims, ok := ctx.Value(claimsContextKey).(*domain.TokenClaims)
	return claims, ok
}

// AuthMiddleware validates the JWT Bearer token and stores claims in context.
func AuthMiddleware(tokenProvider domain.TokenProvider) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if authHeader == "" {
				respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "missing authorization header"})
				return
			}

			parts := strings.SplitN(authHeader, " ", 2)
			if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
				respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid authorization format, expected Bearer <token>"})
				return
			}

			tokenStr := strings.TrimSpace(parts[1])
			claims, err := tokenProvider.ValidateToken(tokenStr)
			if err != nil {
				respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid or expired token"})
				return
			}

			ctx := context.WithValue(r.Context(), claimsContextKey, claims)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// RequireRole enforces Role-Based Access Control (RBAC). Returns 403 Forbidden if staff role is not allowed.
func RequireRole(allowedRoles ...domain.StaffRole) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, ok := GetClaims(r.Context())
			if !ok || claims == nil {
				respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
				return
			}

			isAllowed := false
			for _, role := range allowedRoles {
				if claims.Role == role {
					isAllowed = true
					break
				}
			}

			if !isAllowed {
				respondJSON(w, http.StatusForbidden, map[string]string{
					"error": "forbidden: insufficient permissions for this resource",
				})
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

func respondJSON(w http.ResponseWriter, statusCode int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	_ = json.NewEncoder(w).Encode(data)
}

// NewCORSMiddleware creates a CORS middleware configurable by allowed origins.
// If allowedOriginsStr is empty or "*", it allows all origins (development mode).
// Otherwise it strictly validates incoming Origin against the configured whitelist.
func NewCORSMiddleware(allowedOriginsStr string) func(http.Handler) http.Handler {
	var origins []string
	allowAll := false

	trimmedConf := strings.TrimSpace(allowedOriginsStr)
	if trimmedConf == "" || trimmedConf == "*" {
		allowAll = true
	} else {
		for _, o := range strings.Split(trimmedConf, ",") {
			t := strings.TrimSpace(o)
			if t != "" {
				origins = append(origins, t)
			}
		}
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")

			isAllowed := false
			if allowAll {
				isAllowed = true
			} else if origin != "" {
				for _, o := range origins {
					if strings.EqualFold(o, origin) {
						isAllowed = true
						break
					}
				}
			}

			if isAllowed {
				if allowAll && origin == "" {
					w.Header().Set("Access-Control-Allow-Origin", "*")
				} else if origin != "" {
					w.Header().Set("Access-Control-Allow-Origin", origin)
					w.Header().Set("Access-Control-Allow-Credentials", "true")
				} else {
					w.Header().Set("Access-Control-Allow-Origin", "*")
				}
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Accept, Content-Type, Content-Length, Accept-Encoding, Authorization, X-Requested-With, Idempotency-Key")
				w.Header().Set("Access-Control-Max-Age", "86400")
				w.Header().Set("Vary", "Origin")
			}

			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

// CORSMiddleware enables default CORS for backwards compatibility.
func CORSMiddleware(next http.Handler) http.Handler {
	return NewCORSMiddleware("*")(next)
}

type responseWriterWrapper struct {
	http.ResponseWriter
	statusCode int
}

func (rw *responseWriterWrapper) WriteHeader(code int) {
	rw.statusCode = code
	rw.ResponseWriter.WriteHeader(code)
}

// TracingMiddleware extracts W3C traceparent headers, creates an OpenTelemetry span,
// and sets X-Trace-Id in the HTTP response headers.
func TracingMiddleware(next http.Handler) http.Handler {
	tracer := otel.GetTracerProvider().Tracer("order-service-http")
	propagator := otel.GetTextMapPropagator()

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := propagator.Extract(r.Context(), propagation.HeaderCarrier(r.Header))
		spanName := fmt.Sprintf("%s %s", r.Method, r.URL.Path)

		ctx, span := tracer.Start(ctx, spanName,
			trace.WithSpanKind(trace.SpanKindServer),
			trace.WithAttributes(
				semconv.HTTPRequestMethodKey.String(r.Method),
				semconv.URLPath(r.URL.Path),
			),
		)
		defer span.End()

		traceID := span.SpanContext().TraceID().String()
		if traceID != "" && traceID != "00000000000000000000000000000000" {
			w.Header().Set("X-Trace-Id", traceID)
		}

		wrapped := &responseWriterWrapper{ResponseWriter: w, statusCode: http.StatusOK}
		next.ServeHTTP(wrapped, r.WithContext(ctx))

		span.SetAttributes(semconv.HTTPResponseStatusCode(wrapped.statusCode))
		if wrapped.statusCode >= 500 {
			span.SetStatus(codes.Error, fmt.Sprintf("HTTP %d", wrapped.statusCode))
		} else {
			span.SetStatus(codes.Ok, "")
		}
	})
}

