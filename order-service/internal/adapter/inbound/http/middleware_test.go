package http_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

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

	// Dummy handler that simulates an endpoint returning 200 OK
	dummyHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})

	// Wrap dummy handler with TracingMiddleware
	handler := httpadapter.TracingMiddleware(dummyHandler)

	req := httptest.NewRequest(http.MethodGet, "/api/v1/orders", nil)
	rec := httptest.NewRecorder()

	handler.ServeHTTP(rec, req)

	// Verify status
	if rec.Code != http.StatusOK {
		t.Fatalf("expected HTTP 200, got %d", rec.Code)
	}

	// Verify X-Trace-Id header is present and non-empty
	traceID := rec.Header().Get("X-Trace-Id")
	if traceID == "" {
		t.Fatalf("expected X-Trace-Id header in response, but got empty string")
	}

	if len(traceID) != 32 {
		t.Errorf("expected 32-character hex trace ID, got %s (len: %d)", traceID, len(traceID))
	}
}

func TestCORSMiddleware_Whitelist(t *testing.T) {
	corsMiddleware := httpadapter.NewCORSMiddleware("https://admin.routeforce.com, https://field.routeforce.com")

	dummyHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"ok":true}`))
	})

	handler := corsMiddleware(dummyHandler)

	// 1. Allowed Origin
	req := httptest.NewRequest(http.MethodGet, "/api/v1/orders", nil)
	req.Header.Set("Origin", "https://admin.routeforce.com")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Header().Get("Access-Control-Allow-Origin") != "https://admin.routeforce.com" {
		t.Errorf("expected allowed origin https://admin.routeforce.com, got %s", rec.Header().Get("Access-Control-Allow-Origin"))
	}
	if rec.Header().Get("Access-Control-Allow-Credentials") != "true" {
		t.Errorf("expected allow credentials true")
	}

	// 2. Disallowed Origin
	reqEvil := httptest.NewRequest(http.MethodGet, "/api/v1/orders", nil)
	reqEvil.Header.Set("Origin", "https://malicious-site.com")
	recEvil := httptest.NewRecorder()
	handler.ServeHTTP(recEvil, reqEvil)

	if recEvil.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Errorf("expected empty CORS header for disallowed origin, got %s", recEvil.Header().Get("Access-Control-Allow-Origin"))
	}

	// 3. Preflight OPTIONS
	reqOpt := httptest.NewRequest(http.MethodOptions, "/api/v1/orders", nil)
	reqOpt.Header.Set("Origin", "https://field.routeforce.com")
	recOpt := httptest.NewRecorder()
	handler.ServeHTTP(recOpt, reqOpt)

	if recOpt.Code != http.StatusNoContent {
		t.Errorf("expected preflight 204 No Content, got %d", recOpt.Code)
	}
}
