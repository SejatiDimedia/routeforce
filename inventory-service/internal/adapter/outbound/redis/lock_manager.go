package redis

import (
	"context"
	"fmt"
	"time"

	"routeforce/inventory-service/internal/domain"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/trace"
)

const releaseLockLuaScript = `
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
`

type RedisLockManager struct {
	client *redis.Client
}

func NewRedisLockManager(client *redis.Client) *RedisLockManager {
	return &RedisLockManager{client: client}
}

func (m *RedisLockManager) AcquireLock(ctx context.Context, key string, ttl time.Duration) (func(), error) {
	tracer := otel.GetTracerProvider().Tracer("inventory-service-redis")
	ctx, span := tracer.Start(ctx, "redis.AcquireLock", trace.WithAttributes(
		attribute.String("redis.lock_key", key),
		attribute.String("redis.ttl", ttl.String()),
	))
	defer span.End()

	token := uuid.New().String()
	maxRetries := 15
	retryDelay := 40 * time.Millisecond

	for i := 0; i < maxRetries; i++ {
		success, err := m.client.SetNX(ctx, key, token, ttl).Result()
		if err == nil && success {
			// Lock acquired successfully
			unlock := func() {
				cleanupCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
				defer cancel()
				_ = m.client.Eval(cleanupCtx, releaseLockLuaScript, []string{key}, token).Err()
			}
			return unlock, nil
		}

		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(retryDelay):
		}
	}

	return nil, fmt.Errorf("%w for resource %s", domain.ErrLockAcquisitionFailed, key)
}
