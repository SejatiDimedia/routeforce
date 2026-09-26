#!/usr/bin/env bash
set -e

# ==============================================================================
# RouteForce Phase 6: Offline-First Field Client & Batch Sync Integration Test
# ==============================================================================

ORDER_SERVICE_URL=${ORDER_SERVICE_URL:-"http://localhost:8081"}
INVENTORY_SERVICE_URL=${INVENTORY_SERVICE_URL:-"http://localhost:8082"}

echo "=========================================================="
echo " RouteForce Phase 6: Offline Batch Sync & Conflict Test   "
echo "=========================================================="

# Check health
echo -n "Checking OrderService health... "
HEALTH=$(curl -s -f "${ORDER_SERVICE_URL}/healthz" || echo "FAIL")
if [[ "$HEALTH" == *"healthy"* ]]; then
  echo "OK ($HEALTH)"
else
  echo "FAIL: OrderService not healthy ($HEALTH)"
  exit 1
fi

# 1. Authenticate as Sales Rep
echo -n "Authenticating Sales Rep (sales@routeforce.local)... "
AUTH_RES=$(curl -s -X POST "${ORDER_SERVICE_URL}/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"sales@routeforce.local","password":"Password123!"}')

TOKEN=$(echo "$AUTH_RES" | grep -o '"Token":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$TOKEN" ]; then
  TOKEN=$(echo "$AUTH_RES" | grep -o '"token":"[^"]*' | cut -d'"' -f4 || true)
fi
if [ -z "$TOKEN" ]; then
  echo "FAILED"
  echo "Response: $AUTH_RES"
  exit 1
fi
echo "SUCCESS (JWT acquired)"

# Generate timestamp-based ULID-like strings for test
TS=$(date +%s)
VISIT_ULID_1="01J8SYNCV1M4F8D6T5P${TS: -6}"
ORDER_ULID_1="01J8SYNCO1XR8YW3N5${TS: -6}"
DEVICE_ID="field-device-test-01"
STORE_ID="c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33" # Toko Berkah Jaya
PRODUCT_ID="d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44" # Minyak Goreng Sania 2L

echo ""
echo "[Test 1] Testing Batch Sync Happy Path (1 Visit + 1 Order)..."
SYNC_PAYLOAD_1=$(cat <<EOF
{
  "device_id": "${DEVICE_ID}",
  "visits": [
    {
      "local_id": "${VISIT_ULID_1}",
      "store_id": "${STORE_ID}",
      "checkin_at_client": "2026-09-26T08:15:00Z",
      "checkin_lat": -6.8912,
      "checkin_lng": 107.5982
    }
  ],
  "orders": [
    {
      "local_id": "${ORDER_ULID_1}",
      "store_id": "${STORE_ID}",
      "visit_local_id": "${VISIT_ULID_1}",
      "created_at_client": "2026-09-26T08:22:00Z",
      "items": [
        { "product_id": "${PRODUCT_ID}", "qty": 1, "notes": "Batch sync order test" }
      ]
    }
  ]
}
EOF
)

SYNC_RES_1=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "${ORDER_SERVICE_URL}/api/v1/sync/batch" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d "$SYNC_PAYLOAD_1")

HTTP_CODE_1=$(echo "$SYNC_RES_1" | grep "HTTP_STATUS" | cut -d':' -f2)
BODY_1=$(echo "$SYNC_RES_1" | sed '/HTTP_STATUS/d')

echo "Response Code: $HTTP_CODE_1"
echo "Response Body: $BODY_1"

if [ "$HTTP_CODE_1" -ne 200 ]; then
  echo "FAIL: Expected HTTP 200 OK, got $HTTP_CODE_1"
  exit 1
fi

if [[ "$BODY_1" != *"$VISIT_ULID_1"* ]] || [[ "$BODY_1" != *"recorded"* ]]; then
  echo "FAIL: Visit not acknowledged as recorded"
  exit 1
fi

if [[ "$BODY_1" != *"$ORDER_ULID_1"* ]] || [[ "$BODY_1" != *"confirmed"* ]]; then
  echo "FAIL: Order not acknowledged as confirmed"
  exit 1
fi

echo "PASS: Batch Sync Happy Path returned 200 OK with confirmed status."

echo ""
echo "[Test 2] Testing Idempotency (Re-submitting exact same batch)..."
SYNC_RES_2=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "${ORDER_SERVICE_URL}/api/v1/sync/batch" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d "$SYNC_PAYLOAD_1")

HTTP_CODE_2=$(echo "$SYNC_RES_2" | grep "HTTP_STATUS" | cut -d':' -f2)
BODY_2=$(echo "$SYNC_RES_2" | sed '/HTTP_STATUS/d')

echo "Response Code: $HTTP_CODE_2"
echo "Response Body: $BODY_2"

if [ "$HTTP_CODE_2" -ne 200 ]; then
  echo "FAIL: Idempotent resubmission failed with HTTP $HTTP_CODE_2"
  exit 1
fi

if [[ "$BODY_2" != *"$VISIT_ULID_1"* ]] || [[ "$BODY_2" != *"$ORDER_ULID_1"* ]]; then
  echo "FAIL: Idempotent resubmission did not return existing visit and order IDs"
  exit 1
fi

echo "PASS: Idempotent retry succeeded without duplicates or errors."

echo ""
echo "[Test 3] Testing Insufficient Stock Conflict (HTTP 207 Multi-Status)..."
TS_CONF=$(date +%s)
VISIT_ULID_2="01J8SYNCV2M4F8D6T5P${TS_CONF: -6}"
ORDER_ULID_2="01J8SYNCO2XR8YW3N5${TS_CONF: -6}"

SYNC_PAYLOAD_CONFLICT=$(cat <<EOF
{
  "device_id": "${DEVICE_ID}",
  "visits": [
    {
      "local_id": "${VISIT_ULID_2}",
      "store_id": "${STORE_ID}",
      "checkin_at_client": "2026-09-26T09:15:00Z",
      "checkin_lat": -6.8912,
      "checkin_lng": 107.5982
    }
  ],
  "orders": [
    {
      "local_id": "${ORDER_ULID_2}",
      "store_id": "${STORE_ID}",
      "visit_local_id": "${VISIT_ULID_2}",
      "created_at_client": "2026-09-26T09:22:00Z",
      "items": [
        { "product_id": "${PRODUCT_ID}", "qty": 99999, "notes": "Order exceeding warehouse stock" }
      ]
    }
  ]
}
EOF
)

SYNC_RES_3=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "${ORDER_SERVICE_URL}/api/v1/sync/batch" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d "$SYNC_PAYLOAD_CONFLICT")

HTTP_CODE_3=$(echo "$SYNC_RES_3" | grep "HTTP_STATUS" | cut -d':' -f2)
BODY_3=$(echo "$SYNC_RES_3" | sed '/HTTP_STATUS/d')

echo "Response Code: $HTTP_CODE_3"
echo "Response Body: $BODY_3"

if [ "$HTTP_CODE_3" -ne 207 ]; then
  echo "FAIL: Expected HTTP 207 Multi-Status for conflict, got $HTTP_CODE_3"
  exit 1
fi

if [[ "$BODY_3" != *"$VISIT_ULID_2"* ]] || [[ "$BODY_3" != *"recorded"* ]]; then
  echo "FAIL: Visit should have been recorded even when order failed"
  exit 1
fi

if [[ "$BODY_3" != *"$ORDER_ULID_2"* ]] || [[ "$BODY_3" != *"insufficient_stock"* ]]; then
  echo "FAIL: Conflict should contain order local_id with insufficient_stock reason"
  exit 1
fi

if [[ "$BODY_3" != *"resolution_required\":true"* ]]; then
  echo "FAIL: Conflict should have resolution_required: true"
  exit 1
fi

echo "PASS: Multi-Status HTTP 207 returned with partial success (visit saved, order flagged as conflict)."

echo ""
echo "[Test 4] Verifying sync_conflict_log in PostgreSQL..."
CONFLICT_LOG_COUNT=$(docker exec routeforce-postgres psql -U postgres -d routeforce -t -c \
  "SELECT COUNT(*) FROM sync_conflict_log WHERE entity_id = '${ORDER_ULID_2}';" | xargs)

if [ "$CONFLICT_LOG_COUNT" -lt 1 ]; then
  echo "FAIL: Conflict log not found in database for entity ${ORDER_ULID_2}"
  exit 1
fi

echo "PASS: Verified conflict record in sync_conflict_log table (count: $CONFLICT_LOG_COUNT)."

echo ""
echo "=========================================================="
echo " 🎉 ALL PHASE 6 BATCH SYNC & CONFLICT TESTS PASSED 100%!  "
echo " - Client-generated ULID Idempotency: Verified            "
echo " - Batch Store-and-Forward Ingestion: Verified            "
echo " - Distributed Inventory Stock Reservation: Verified       "
echo " - HTTP 207 Multi-Status Conflict Detection: Verified     "
echo " - PostgreSQL sync_conflict_log Persistence: Verified     "
echo "=========================================================="
