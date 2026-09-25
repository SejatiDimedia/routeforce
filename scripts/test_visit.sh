#!/usr/bin/env bash
set -e

BASE_URL="http://localhost:8081"

echo "=========================================================="
echo "RouteForce Phase 2: Visit & Check-in Offline-First Test"
echo "=========================================================="

# 1. Login as Sales Rep
echo ""
echo "1. Authenticating as Sales Rep (sales@routeforce.local)..."
LOGIN_RESP=$(curl -s -X POST "${BASE_URL}/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"sales@routeforce.local","password":"Password123!"}')

SALES_TOKEN=$(echo "$LOGIN_RESP" | grep -o '"Token":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$SALES_TOKEN" ]; then
  SALES_TOKEN=$(echo "$LOGIN_RESP" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
fi

if [ -z "$SALES_TOKEN" ]; then
  echo "❌ Login Sales Rep Failed! Response: $LOGIN_RESP"
  exit 1
fi
echo "✅ Sales Rep authenticated. JWT Token acquired."

# 2. Login as Warehouse Staff (for RBAC test)
echo ""
echo "2. Authenticating as Warehouse Staff (for RBAC testing)..."
WH_RESP=$(curl -s -X POST "${BASE_URL}/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"warehouse@routeforce.local","password":"Password123!"}')

WH_TOKEN=$(echo "$WH_RESP" | grep -o '"Token":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$WH_TOKEN" ]; then
  WH_TOKEN=$(echo "$WH_RESP" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
fi
echo "✅ Warehouse Staff authenticated."

# 3. Simulate Offline Check-in: Client generates ULID and records GPS offline
echo ""
echo "3. Simulating Offline Check-in (client records GPS and ULID locally before syncing)..."
# Sample 26-char Crockford Base32 ULID
TODAY_DATE=$(date -u +"%Y-%m-%d")
# Append a unique suffix per test run to allow multiple runs on the same day
CLIENT_VISIT_ULID="01J8VISITM4F8D6T5P$(date +%s | tail -c 7)"
CLIENT_CHECKIN_TIME="${TODAY_DATE}T08:15:00Z"
STORE_ID="c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33" # Toko Berkah Jaya (-6.8912, 107.5982)

CHECKIN_RESP=$(curl -s -w "\n%{http_code}" -X POST "${BASE_URL}/api/v1/visits/checkin" \
  -H "Authorization: Bearer ${SALES_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{
    \"id\": \"${CLIENT_VISIT_ULID}\",
    \"store_id\": \"${STORE_ID}\",
    \"checkin_at_client\": \"${CLIENT_CHECKIN_TIME}\",
    \"checkin_lat\": -6.8912,
    \"checkin_lng\": 107.5982
  }")

HTTP_STATUS=$(echo "$CHECKIN_RESP" | tail -n 1)
RESP_BODY=$(echo "$CHECKIN_RESP" | sed '$d')

if [ "$HTTP_STATUS" -eq 201 ]; then
  echo "✅ Check-in synced successfully (HTTP 201 Created)"
  echo "   Response: $RESP_BODY"
else
  echo "❌ Check-in failed! Status: $HTTP_STATUS, Body: $RESP_BODY"
  exit 1
fi

# 4. Verify Active / Today's Visits
echo ""
echo "4. Testing GET /api/v1/visits/today..."
TODAY_RESP=$(curl -s -X GET "${BASE_URL}/api/v1/visits/today" \
  -H "Authorization: Bearer ${SALES_TOKEN}")

if echo "$TODAY_RESP" | grep -q "${CLIENT_VISIT_ULID}"; then
  echo "✅ Visit found in today's visits list!"
else
  echo "❌ Visit not found in today's visits! Response: $TODAY_RESP"
  exit 1
fi

# 5. Testing GET /api/v1/visits/{id}
echo ""
echo "5. Testing GET /api/v1/visits/${CLIENT_VISIT_ULID}..."
DETAIL_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X GET "${BASE_URL}/api/v1/visits/${CLIENT_VISIT_ULID}" \
  -H "Authorization: Bearer ${SALES_TOKEN}")

if [ "$DETAIL_STATUS" -eq 200 ]; then
  echo "✅ Visit detail retrieved successfully (HTTP 200 OK)"
else
  echo "❌ Failed to retrieve visit detail, status: $DETAIL_STATUS"
  exit 1
fi

# 6. Test Negative Validations
echo ""
echo "6. Testing Negative Validations:"

# 6a. Invalid GPS coordinates (Expected: 400 Bad Request)
echo "   a. Invalid GPS coordinates (Lat: 999.0)..."
INV_GPS_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/v1/visits/checkin" \
  -H "Authorization: Bearer ${SALES_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{
    \"store_id\": \"${STORE_ID}\",
    \"checkin_lat\": 999.0,
    \"checkin_lng\": 107.5982
  }")
if [ "$INV_GPS_STATUS" -eq 400 ]; then
  echo "      ✅ Blocked with HTTP 400 Bad Request"
else
  echo "      ❌ Expected HTTP 400, got: $INV_GPS_STATUS"
  exit 1
fi

# 6b. Non-existent Store (Expected: 404 Not Found)
echo "   b. Non-existent store ID..."
NOT_FOUND_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/v1/visits/checkin" \
  -H "Authorization: Bearer ${SALES_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{
    \"store_id\": \"00000000-0000-0000-0000-000000000000\",
    \"checkin_lat\": -6.8912,
    \"checkin_lng\": 107.5982
  }")
if [ "$NOT_FOUND_STATUS" -eq 404 ]; then
  echo "      ✅ Blocked with HTTP 404 Not Found"
else
  echo "      ❌ Expected HTTP 404, got: $NOT_FOUND_STATUS"
  exit 1
fi

# 6c. RBAC Guard: Warehouse staff tries to check-in (Expected: 403 Forbidden)
echo "   c. RBAC Guard: Warehouse staff check-in attempt..."
RBAC_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/v1/visits/checkin" \
  -H "Authorization: Bearer ${WH_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{
    \"store_id\": \"${STORE_ID}\",
    \"checkin_lat\": -6.8912,
    \"checkin_lng\": 107.5982
  }")
if [ "$RBAC_STATUS" -eq 403 ]; then
  echo "      ✅ Blocked with HTTP 403 Forbidden"
else
  echo "      ❌ Expected HTTP 403, got: $RBAC_STATUS"
  exit 1
fi

# 6d. Missing Bearer Token (Expected: 401 Unauthorized)
echo "   d. Unauthenticated check-in attempt..."
UNAUTH_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/v1/visits/checkin" \
  -H "Content-Type: application/json" \
  -d "{\"store_id\":\"${STORE_ID}\",\"checkin_lat\":-6.8912,\"checkin_lng\":107.5982}")
if [ "$UNAUTH_STATUS" -eq 401 ]; then
  echo "      ✅ Blocked with HTTP 401 Unauthorized"
else
  echo "      ❌ Expected HTTP 401, got: $UNAUTH_STATUS"
  exit 1
fi

# 7. Simulate Checkout from Visit
echo ""
echo "7. Simulating Checkout from Visit (30 minutes duration)..."
CLIENT_CHECKOUT_TIME="${TODAY_DATE}T08:45:00Z"

CHECKOUT_RESP=$(curl -s -w "\n%{http_code}" -X POST "${BASE_URL}/api/v1/visits/${CLIENT_VISIT_ULID}/checkout" \
  -H "Authorization: Bearer ${SALES_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{
    \"checkout_at_client\": \"${CLIENT_CHECKOUT_TIME}\"
  }")

CHECKOUT_STATUS=$(echo "$CHECKOUT_RESP" | tail -n 1)
CHECKOUT_BODY=$(echo "$CHECKOUT_RESP" | sed '$d')

if [ "$CHECKOUT_STATUS" -eq 200 ]; then
  echo "✅ Checkout completed successfully (HTTP 200 OK)"
  echo "   Response: $CHECKOUT_BODY"
else
  echo "❌ Checkout failed! Status: $CHECKOUT_STATUS, Body: $CHECKOUT_BODY"
  exit 1
fi

# 8. Test Checkout Negative Validations
echo ""
echo "8. Testing Checkout Negative Cases:"

# 8a. Checkout again when already checked out (Expected: 409 Conflict)
echo "   a. Attempting second checkout on same visit..."
ALREADY_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/v1/visits/${CLIENT_VISIT_ULID}/checkout" \
  -H "Authorization: Bearer ${SALES_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"checkout_at_client\": \"${TODAY_DATE}T09:00:00Z\"}")
if [ "$ALREADY_STATUS" -eq 409 ]; then
  echo "      ✅ Blocked with HTTP 409 Conflict"
else
  echo "      ❌ Expected HTTP 409, got: $ALREADY_STATUS"
  exit 1
fi

echo ""
echo "=========================================================="
echo "🎉 ALL PHASE 2 VISIT & CHECK-IN TESTS PASSED SUCCESSFULLY!"
echo "=========================================================="
