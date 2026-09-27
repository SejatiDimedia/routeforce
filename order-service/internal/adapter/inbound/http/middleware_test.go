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
