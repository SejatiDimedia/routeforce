package redis_test

import (
	"context"
	"os"
	"testing"
	"time"

	goredis "github.com/redis/go-redis/v9"
	redisadapter "routeforce/inventory-service/internal/adapter/outbound/redis"
)

func getRedisClient(t *testing.T) *goredis.Client {
	redisAddr := os.Getenv("REDIS_ADDR")
	if redisAddr == "" {
		redisAddr = "localhost:6379"
	}

	client := goredis.NewClient(&goredis.Options{
		Addr: redisAddr,
	})

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	if err := client.Ping(ctx).Err(); err != nil {
		t.Skipf("Redis is not available at %s, skipping test: %v", redisAddr, err)
	}

	return client
}

func TestRedisLockManager_AcquireAndRelease(t *testing.T) {
	client := getRedisClient(t)
	defer client.Close()

	lockMgr := redisadapter.NewRedisLockManager(client)
	lockKey := "test:lock:product:123"

	// Ensure clean slate
	client.Del(context.Background(), lockKey)

	// 1. Acquire lock
	unlock1, err := lockMgr.AcquireLock(context.Background(), lockKey, 5*time.Second)
	if err != nil {
		t.Fatalf("failed to acquire lock: %v", err)
	}

	// Lock key must exist in Redis
	val, err := client.Get(context.Background(), lockKey).Result()
	if err != nil || val == "" {
		t.Fatalf("lock key should exist in Redis, got val=%s, err=%v", val, err)
	}

	// 2. Release lock
	unlock1()

	// Lock key should no longer exist in Redis
	exists, err := client.Exists(context.Background(), lockKey).Result()
	if err != nil || exists != 0 {
		t.Fatalf("lock key should be deleted after unlock, exists=%d, err=%v", exists, err)
	}

	// 3. Acquire again immediately should succeed
	unlock2, err := lockMgr.AcquireLock(context.Background(), lockKey, 5*time.Second)
	if err != nil {
		t.Fatalf("failed to acquire lock second time: %v", err)
	}
	defer unlock2()
}

func TestRedisLockManager_ContentionAndTimeout(t *testing.T) {
	client := getRedisClient(t)
	defer client.Close()

	lockMgr := redisadapter.NewRedisLockManager(client)
	lockKey := "test:lock:product:456"

	// Ensure clean slate
	client.Del(context.Background(), lockKey)

	// Caller 1 acquires lock
	unlock1, err := lockMgr.AcquireLock(context.Background(), lockKey, 5*time.Second)
	if err != nil {
		t.Fatalf("caller 1 failed to acquire lock: %v", err)
	}
	defer unlock1()

	// Caller 2 tries to acquire same lock with a short timeout context
	ctxShort, cancel := context.WithTimeout(context.Background(), 150*time.Millisecond)
	defer cancel()

	_, err2 := lockMgr.AcquireLock(ctxShort, lockKey, 2*time.Second)
	if err2 == nil {
		t.Fatalf("caller 2 should have failed to acquire locked resource, but succeeded")
	}
}
