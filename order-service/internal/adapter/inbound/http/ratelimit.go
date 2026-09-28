package http

import (
	"encoding/json"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// IPRateLimiter provides thread-safe, in-memory token-bucket rate limiting per IP address.
type IPRateLimiter struct {
	mu       sync.Mutex
	visitors map[string]*clientBucket
	rate     float64 // tokens added per second
	burst    float64 // maximum token bucket capacity
}

type clientBucket struct {
	tokens   float64
	lastSeen time.Time
}

// NewIPRateLimiter initializes a rate limiter with given rps (tokens/sec) and burst capacity.
func NewIPRateLimiter(rps float64, burst int) *IPRateLimiter {
	limiter := &IPRateLimiter{
		visitors: make(map[string]*clientBucket),
		rate:     rps,
		burst:    float64(burst),
	}

	// Periodically evict idle IP entries (> 5 minutes inactive) to prevent unbounded memory growth.
	go func() {
		ticker := time.NewTicker(2 * time.Minute)
		for range ticker.C {
			limiter.cleanup(5 * time.Minute)
		}
	}()

	return limiter
}

func (l *IPRateLimiter) cleanup(idleTimeout time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	for ip, v := range l.visitors {
		if now.Sub(v.lastSeen) > idleTimeout {
			delete(l.visitors, ip)
		}
	}
}

// Allow reports whether a request from the given IP is permitted under the rate limit.
func (l *IPRateLimiter) Allow(ip string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := time.Now()
	v, exists := l.visitors[ip]
	if !exists {
		l.visitors[ip] = &clientBucket{
			tokens:   l.burst - 1,
			lastSeen: now,
		}
		return true
	}

	// Replenish tokens based on elapsed duration
	elapsed := now.Sub(v.lastSeen).Seconds()
	v.lastSeen = now
	v.tokens += elapsed * l.rate
	if v.tokens > l.burst {
		v.tokens = l.burst
	}

	if v.tokens >= 1.0 {
		v.tokens -= 1.0
		return true
	}

	return false
}

// GetClientIP extracts the real client IP address considering proxy headers.
func GetClientIP(r *http.Request) string {
	// 1. Forwarded for (standard reverse proxy header, take leftmost client IP)
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		clientIP := strings.TrimSpace(parts[0])
		if clientIP != "" {
			return clientIP
		}
	}

	// 2. X-Real-IP (nginx convention)
	if xri := r.Header.Get("X-Real-IP"); xri != "" {
		return strings.TrimSpace(xri)
	}

	// 3. Fallback to RemoteAddr
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	return r.RemoteAddr
}

// Middleware wraps an http.Handler with rate limiting enforcement.
func (l *IPRateLimiter) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := GetClientIP(r)
		if !l.Allow(ip) {
			w.Header().Set("Retry-After", "1")
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusTooManyRequests)
			_ = json.NewEncoder(w).Encode(map[string]string{
				"error": "too many requests, please slow down",
			})
			return
		}
		next.ServeHTTP(w, r)
	})
}
