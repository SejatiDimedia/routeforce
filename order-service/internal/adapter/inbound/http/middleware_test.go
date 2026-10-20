package http_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/contrib/otelfiber/v2"
	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"go.opentelemetry.io/otel"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"

	httpadapter "routeforce/order-service/internal/adapter/inbound/http"
)

func initTracerForTest() *sdktrace.TracerProvider {
	tp := sdktrace.NewTracerProvider(sdktrace.WithSampler(sdktrace.AlwaysSample()))
	otel.SetTracerProvider(tp)
	return tp
}

func TestTracingMiddleware_InjectsTraceIDHeader(t *testing.T) {
	tp := initTracerForTest()
	defer func() { _ = tp.Shutdown(context.Background()) }()

	app := fiber.New()
	app.Use(otelfiber.Middleware())
	app.Use(httpadapter.TraceIDMiddleware())

	app.Get("/api/v1/orders", func(c *fiber.Ctx) error {
		return c.Status(fiber.StatusOK).JSON(fiber.Map{"status": "ok"})
	})

	req := httptest.NewRequest(http.MethodGet, "/api/v1/orders", nil)
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// Verify status
	if resp.StatusCode != fiber.StatusOK {
		t.Fatalf("expected HTTP 200, got %d", resp.StatusCode)
	}

	// Verify X-Trace-Id header is present and 32 chars
	traceID := resp.Header.Get("X-Trace-Id")
	if traceID == "" {
		t.Fatalf("expected X-Trace-Id header in response, but got empty string")
	}

	if len(traceID) != 32 {
		t.Errorf("expected 32-character hex trace ID, got %s (len: %d)", traceID, len(traceID))
	}
}

func TestCORSMiddleware_Whitelist(t *testing.T) {
	app := fiber.New()
	app.Use(cors.New(cors.Config{
		AllowOrigins:     "https://admin.routeforce.com, https://field.routeforce.com",
		AllowCredentials: true,
		AllowMethods:     "GET, POST, PUT, DELETE, OPTIONS",
	}))

	app.Get("/api/v1/orders", func(c *fiber.Ctx) error {
		return c.Status(fiber.StatusOK).JSON(fiber.Map{"ok": true})
	})

	// 1. Allowed Origin
	req := httptest.NewRequest(http.MethodGet, "/api/v1/orders", nil)
	req.Header.Set("Origin", "https://admin.routeforce.com")
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if resp.Header.Get("Access-Control-Allow-Origin") != "https://admin.routeforce.com" {
		t.Errorf("expected allowed origin https://admin.routeforce.com, got %s", resp.Header.Get("Access-Control-Allow-Origin"))
	}
	if resp.Header.Get("Access-Control-Allow-Credentials") != "true" {
		t.Errorf("expected allow credentials true")
	}

	// 2. Disallowed Origin
	reqEvil := httptest.NewRequest(http.MethodGet, "/api/v1/orders", nil)
	reqEvil.Header.Set("Origin", "https://malicious-site.com")
	respEvil, _ := app.Test(reqEvil)

	if respEvil.Header.Get("Access-Control-Allow-Origin") != "" {
		t.Errorf("expected empty CORS header for disallowed origin, got %s", respEvil.Header.Get("Access-Control-Allow-Origin"))
	}

	// 3. Preflight OPTIONS
	reqOpt := httptest.NewRequest(http.MethodOptions, "/api/v1/orders", nil)
	reqOpt.Header.Set("Origin", "https://field.routeforce.com")
	reqOpt.Header.Set("Access-Control-Request-Method", "GET")
	respOpt, _ := app.Test(reqOpt)

	if respOpt.StatusCode != fiber.StatusNoContent && respOpt.StatusCode != fiber.StatusOK {
		t.Errorf("expected preflight 204 or 200, got %d", respOpt.StatusCode)
	}
}
