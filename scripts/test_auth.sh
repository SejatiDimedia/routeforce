#!/usr/bin/env bash
set -e

BASE_URL="http://localhost:8081"

echo "=================================================="
echo "RouteForce Phase 1: Auth & RBAC Verification Test"
echo "=================================================="

# 1. Test Login Sales Rep
echo ""
echo "1. Testing Login as Sales Rep (sales@routeforce.local)..."
LOGIN_RESP=$(curl -s -X POST "${BASE_URL}/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"sales@routeforce.local","password":"Password123!"}')

SALES_TOKEN=$(echo "$LOGIN_RESP" | grep -o '"Token":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$SALES_TOKEN" ]; then
  # Fallback JSON key lowercase
  SALES_TOKEN=$(echo "$LOGIN_RESP" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
fi

if [ -z "$SALES_TOKEN" ]; then
  echo "❌ Login Sales Rep Failed! Response: $LOGIN_RESP"
  exit 1
fi
echo "✅ Login Sales Rep Success! JWT Token obtained."

# 2. Test Profile with Token
echo ""
echo "2. Testing GET /api/v1/staff/profile with Bearer Token..."
PROFILE_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X GET "${BASE_URL}/api/v1/staff/profile" \
  -H "Authorization: Bearer ${SALES_TOKEN}")

if [ "$PROFILE_STATUS" -eq 200 ]; then
  echo "✅ Profile accessed successfully (HTTP $PROFILE_STATUS)"
else
  echo "❌ Profile access failed with status: $PROFILE_STATUS"
  exit 1
fi

# 3. Test RBAC: Sales Rep tries to assign store (Should get 403 Forbidden)
echo ""
echo "3. Testing RBAC Guard: Sales Rep attempts to assign a store (Expected: 403 Forbidden)..."
RBAC_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/v1/stores/c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33/assign" \
  -H "Authorization: Bearer ${SALES_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"sales_rep_id":"b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22"}')

if [ "$RBAC_STATUS" -eq 403 ]; then
  echo "✅ RBAC successfully blocked Sales Rep with HTTP 403 Forbidden!"
else
  echo "❌ Expected 403 Forbidden, got HTTP $RBAC_STATUS"
  exit 1
fi

# 4. Test Login Supervisor
echo ""
echo "4. Testing Login as Supervisor (supervisor@routeforce.local)..."
SPV_RESP=$(curl -s -X POST "${BASE_URL}/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"supervisor@routeforce.local","password":"Password123!"}')

SPV_TOKEN=$(echo "$SPV_RESP" | grep -o '"Token":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$SPV_TOKEN" ]; then
  SPV_TOKEN=$(echo "$SPV_RESP" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
fi

if [ -z "$SPV_TOKEN" ]; then
  echo "❌ Login Supervisor Failed! Response: $SPV_RESP"
  exit 1
fi
echo "✅ Login Supervisor Success!"

# 5. Test Store Assignment by Supervisor (Should get 200 OK)
echo ""
echo "5. Testing Store Assignment by Supervisor (Expected: 200 OK)..."
ASSIGN_RESP=$(curl -s -w "\n%{http_code}" -X POST "${BASE_URL}/api/v1/stores/c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33/assign" \
  -H "Authorization: Bearer ${SPV_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"sales_rep_id":"b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22"}')

ASSIGN_STATUS=$(echo "$ASSIGN_RESP" | tail -n1)
if [ "$ASSIGN_STATUS" -eq 200 ]; then
  echo "✅ Store assignment by Supervisor succeeded with HTTP 200 OK!"
else
  echo "❌ Store assignment failed with HTTP $ASSIGN_STATUS: $ASSIGN_RESP"
  exit 1
fi

# 6. Test Routes Today for Sales Rep (Should get 200 OK with assigned stores)
echo ""
echo "6. Testing GET /api/v1/routes/today for Sales Rep..."
ROUTES_RESP=$(curl -s -w "\n%{http_code}" -X GET "${BASE_URL}/api/v1/routes/today" \
  -H "Authorization: Bearer ${SALES_TOKEN}")

ROUTES_STATUS=$(echo "$ROUTES_RESP" | tail -n1)
if [ "$ROUTES_STATUS" -eq 200 ]; then
  echo "✅ Routes Today fetched successfully with HTTP 200 OK!"
else
  echo "❌ Routes Today failed with HTTP $ROUTES_STATUS"
  exit 1
fi

echo ""
echo "=================================================="
echo "🎉 ALL AUTH & RBAC VERIFICATION TESTS PASSED!"
echo "=================================================="
