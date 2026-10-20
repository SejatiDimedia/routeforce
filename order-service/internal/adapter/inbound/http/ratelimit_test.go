package http_test

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	httpadapter "routeforce/order-service/internal/adapter/inbound/http"
)

func TestIPRateLimiter_AllowsWithinBurstAndRate(t *testing.T) {
	limiter := httpadapter.NewIPRateLimiter(10.0, 3)

	dummyHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"ok":true}`))
	})

	handler := limiter.Middleware(dummyHandler)

	// First 3 requests should pass (burst capacity = 3)
	for i := 1; i <= 3; i++ {
		req := httptest.NewRequest(http.MethodGet, "/test", nil)
		req.RemoteAddr = "192.168.1.100:12345"
		rec := httptest.NewRecorder()

		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("request %d expected HTTP 200, got %d", i, rec.Code)
		}
	}

	// 4th immediate request should be throttled (HTTP 429)
	req := httptest.NewRequest(http.MethodGet, "/test", nil)
	req.RemoteAddr = "192.168.1.100:12345"
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("expected HTTP 429 Too Many Requests, got %d", rec.Code)
	}

	// Request from another IP should still be allowed
	req2 := httptest.NewRequest(http.MethodGet, "/test", nil)
	req2.RemoteAddr = "10.0.0.1:54321"
	rec2 := httptest.NewRecorder()
	handler.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusOK {
		t.Fatalf("different IP expected HTTP 200, got %d", rec2.Code)
	}

	// Wait 200ms for tokens to refill (rate = 10/s => 2 tokens added)
	time.Sleep(200 * time.Millisecond)

	rec3 := httptest.NewRecorder()
	handler.ServeHTTP(rec3, req)
	if rec3.Code != http.StatusOK {
		t.Fatalf("after refill expected HTTP 200, got %d", rec3.Code)
	}
}

func TestGetClientIP_XForwardedFor(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/test", nil)
	req.Header.Set("X-Forwarded-For", "203.0.113.195, 70.41.3.18, 150.172.238.178")
	req.RemoteAddr = "10.0.0.1:1234"

	ip := httpadapter.GetClientIP(req)
	if ip != "203.0.113.195" {
		t.Errorf("expected 203.0.113.195, got %s", ip)
	}
}
