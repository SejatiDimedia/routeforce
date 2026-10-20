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

// releaseLockLuaScript mengecek apakah token pemegang lock masih sesuai sebelum menghapus lock key.
// Ini mencegah race condition di mana Process A menghapus lock milik Process B setelah TTL Process A habis.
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

// AcquireLock mencoba mendapatkan distributed lock pada Redis untuk key tertentu.
// Jika berhasil, mengembalikan fungsi unlock() dan nil error.
// Jika gagal setelah retries, mengembalikan domain.ErrLockAcquisitionFailed.
func (m *RedisLockManager) AcquireLock(ctx context.Context, key string, ttl time.Duration) (func(), error) {
	tracer := otel.GetTracerProvider().Tracer("inventory-service-redis")
	ctx, span := tracer.Start(ctx, "redis.AcquireLock", trace.WithAttributes(
		attribute.String("redis.lock_key", key),
		attribute.String("redis.ttl", ttl.String()),
	))
	defer span.End()

	// 1. Generate token UUID unik sebagai identitas kepemilikan lock ini
	token := uuid.New().String()
	maxRetries := 15
	retryDelay := 40 * time.Millisecond
	// 2. Loop perulangan retry untuk memperebutkan lock
	for i := 0; i < maxRetries; i++ {
		// SetNX: SET if Not eXists dengan masa aktif ttl
		success, err := m.client.SetNX(ctx, key, token, ttl).Result()
		if err == nil && success {
			// Berhasil mendapatkan lock!
			// Buat closure function untuk melepaskan lock secara aman menggunakan Lua script
			unlock := func() {
				cleanupCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
				defer cancel()
				_ = m.client.Eval(cleanupCtx, releaseLockLuaScript, []string{key}, token).Err()
			}
			return unlock, nil
		}
		// Jika belum dapat, cek apakah context dibatalkan, atau tunggu sejenak sebelum retry
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(retryDelay):
		}
	}
	// 3. Jika setelah 15x percobaan tetap gagal mendapatkan lock
	return nil, fmt.Errorf("%w for resource %s", domain.ErrLockAcquisitionFailed, key)
}
