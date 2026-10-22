.PHONY: all test lint docker-up docker-down docker-logs proto help test-auth test-visit test-order-core test-inventory test-outbox test-sync test-dashboard test-report test-client

help:
	@echo "RouteForce Development Commands:"
	@echo "  make test              - Run unit tests for all services, field-client, and admin-dashboard"
	@echo "  make test-client       - Run unit tests for offline field-client"
	@echo "  make docker-up         - Start infrastructure and services via Docker Compose"
	@echo "  make docker-down       - Stop all running containers and remove volumes"
	@echo "  make docker-logs       - Stream logs from Docker Compose"
	@echo "  make test-auth         - Run Phase 1 Auth & RBAC verification tests"
	@echo "  make test-visit        - Run Phase 2 Visit & Check-in verification tests"
	@echo "  make test-order-core   - Run Phase 3 Order & Product Core verification tests"
	@echo "  make test-inventory    - Run Phase 4 Inventory & Reservation Lock verification tests"
	@echo "  make test-outbox       - Run Phase 5 Outbox Pattern & Warehouse Events verification tests"
	@echo "  make test-sync         - Run Phase 6 Offline Batch Sync verification tests"
	@echo "  make test-dashboard    - Run Phase 6b Admin Dashboard & Order Approval verification tests"
	@echo "  make test-report       - Run Phase 7 MongoDB Catalog & Reporting verification tests"

test:
	@echo "Running order-service unit tests..."
	cd order-service && go test -v -race ./internal/application/...
	@echo "Running inventory-service unit tests..."
	cd inventory-service && go test -v -race ./internal/application/...
	@echo "Running notification-service build check..."
	cd notification-service && npm run build
	@echo "Running field-client unit tests..."
	cd field-client && npm test
	@echo "Running admin-dashboard unit tests..."
	cd admin-dashboard && npm test

test-client:
	@echo "Running field-client unit tests..."
	cd field-client && npm test

docker-up:
	docker compose up -d --build

docker-down:
	docker compose down -v

docker-logs:
	docker compose logs -f

test-create-order:
	@echo "Sending CreateOrder & GetOrder request via Go gRPC client..."
	cd order-service && go run ./cmd/client/main.go

test-create-order-grpcurl:
	@echo "Sending CreateOrder request via grpcurl docker..."
	docker run --rm --network host fullstorydev/grpcurl -plaintext \
		-d '{"store_id":"c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33","sales_rep_id":"b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22","channel":"field_visit","items":[{"product_id":"d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44","qty":2,"notes":"Test order Phase 0"}]}' \
		localhost:50051 order.v1.OrderService/CreateOrder

test-auth:
	@echo "Running Phase 1 Auth & RBAC verification tests..."
	bash scripts/test_auth.sh

test-visit:
	@echo "Running Phase 2 Visit & Check-in verification tests..."
	bash scripts/test_visit.sh

test-order-core:
	@echo "Running Phase 3 Order & Product Core verification tests..."
	bash scripts/test_order_core.sh

test-inventory:
	@echo "Running Phase 4 Inventory & Reservation Lock verification tests..."
	bash scripts/test_inventory_reservation.sh

test-outbox:
	@echo "Running Phase 5 Outbox Pattern & Warehouse Events verification tests..."
	bash scripts/test_outbox_events.sh

test-sync:
	@echo "Running Phase 6 Offline Batch Sync verification tests..."
	bash scripts/test_offline_sync.sh

test-dashboard:
	@echo "Running Phase 6b Admin Dashboard & Order Approval verification tests..."
	bash scripts/test_admin_dashboard.sh

test-report:
	@echo "Running Phase 7 MongoDB Catalog & Reporting verification tests..."
	bash scripts/test_mongodb_reporting.sh

seed-scale:
	@echo "Seeding high-scale enterprise data (10+ territories, 50+ reps, 1000+ stores, 100+ products)..."
	cd order-service && go run ./cmd/seeder/main.go

test-stress-orders:
	@echo "Running k6 concurrent CreateOrder stress test..."
	k6 run loadtest/stress_create_order.js

test-stress-sync:
	@echo "Running k6 store-and-forward batch sync storm test..."
	k6 run loadtest/stress_sync_batch.js

test-stress-race:
	@echo "Running k6 high-concurrency stock reservation race condition test..."
	k6 run loadtest/stress_stock_race.js

test-stress: test-stress-orders test-stress-sync test-stress-race



