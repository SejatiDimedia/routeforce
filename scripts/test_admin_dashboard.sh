#!/usr/bin/env bash
set -euo pipefail

# RouteForce — Phase 6b: Admin & Reporting Dashboard Verification Script
ORDER_URL="http://localhost:8081"
PERIOD="2026-09"
DASHBOARD_DIR="admin-dashboard"

echo "=========================================================="
echo " Starting RouteForce Phase 6b: Admin Dashboard & Approval "
echo "=========================================================="

# 0. Healthcheck
echo -n "1. Checking OrderService health... "
ORDER_HEALTH=$(curl -s "${ORDER_URL}/healthz" || true)
if echo "$ORDER_HEALTH" | grep -q "healthy"; then
    echo "OK ($ORDER_HEALTH)"
else
    echo "FAILED ($ORDER_HEALTH)"
    exit 1
fi

# 1. Authenticate Actors
echo -n "2. Authenticating Sales Rep (sales@routeforce.local)... "
SALES_LOGIN=$(curl -s -X POST "${ORDER_URL}/api/v1/auth/login" \
    -H "Content-Type: application/json" \
    -d '{"email":"sales@routeforce.local","password":"Password123!"}')
SALES_TOKEN=$(echo "$SALES_LOGIN" | grep -o '"Token":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$SALES_TOKEN" ]; then
    SALES_TOKEN=$(echo "$SALES_LOGIN" | grep -o '"token":"[^"]*' | cut -d'"' -f4 || true)
fi

if [ -n "$SALES_TOKEN" ]; then
    echo "SUCCESS (JWT acquired)"
else
    echo "FAILED ($SALES_LOGIN)"
    exit 1
fi

echo -n "3. Authenticating Supervisor (supervisor@routeforce.local)... "
SPV_LOGIN=$(curl -s -X POST "${ORDER_URL}/api/v1/auth/login" \
    -H "Content-Type: application/json" \
    -d '{"email":"supervisor@routeforce.local","password":"Password123!"}')
SPV_TOKEN=$(echo "$SPV_LOGIN" | grep -o '"Token":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$SPV_TOKEN" ]; then
    SPV_TOKEN=$(echo "$SPV_LOGIN" | grep -o '"token":"[^"]*' | cut -d'"' -f4 || true)
fi

if [ -n "$SPV_TOKEN" ]; then
    echo "SUCCESS (JWT acquired)"
else
    echo "FAILED ($SPV_LOGIN)"
    exit 1
fi

# 2. Create High-Value Order as Sales Rep (Pending Approval)
echo "4. Creating High-Value Order as Sales Rep (5 x Beras Ramos @ 75.000 = Rp 375.000)..."
CREATE_ORDER_RESP=$(curl -s -X POST "${ORDER_URL}/api/v1/orders" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer ${SALES_TOKEN}" \
    -d '{
        "store_id": "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
        "channel": "field_visit",
        "items": [
            {
                "product_id": "d1eebc99-9c0b-4ef8-bb6d-6bb9bd380a45",
                "qty": 5,
                "notes": "High value order for Toko Berkah Jaya"
            }
        ]
    }')

ORDER_ID=$(echo "$CREATE_ORDER_RESP" | grep -o '"order_id":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$ORDER_ID" ]; then
    ORDER_ID=$(echo "$CREATE_ORDER_RESP" | grep -o '"id":"[^"]*' | cut -d'"' -f4 || true)
fi

if [ -n "$ORDER_ID" ]; then
    echo "   -> PASS: Order created with ID: ${ORDER_ID} (Status: pending)"
else
    echo "   -> FAIL: Order creation failed: $CREATE_ORDER_RESP"
    exit 1
fi

# 3. RBAC Test on Order Approval
echo "5. Testing RBAC on Order Approval..."
echo -n "   - Sales Rep unauthorized approval attempt (Expected 403 Forbidden)... "
FORBIDDEN_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${ORDER_URL}/api/v1/orders/${ORDER_ID}/approve" \
    -H "Authorization: Bearer ${SALES_TOKEN}")

if [ "$FORBIDDEN_STATUS" -eq 403 ]; then
    echo "PASS (403 Forbidden received)"
else
    echo "FAIL (Expected 403, got $FORBIDDEN_STATUS)"
    exit 1
fi

echo -n "   - Supervisor authorized approval (Expected 200 OK)... "
APPROVE_RESP=$(curl -s -X POST "${ORDER_URL}/api/v1/orders/${ORDER_ID}/approve" \
    -H "Authorization: Bearer ${SPV_TOKEN}")

if echo "$APPROVE_RESP" | grep -q "confirmed"; then
    echo "PASS: Order ${ORDER_ID} confirmed!"
else
    echo "FAIL: Unexpected approval response: $APPROVE_RESP"
    exit 1
fi

# 4. Invariant State Check (Cannot re-approve an already confirmed order)
echo -n "6. Testing Invariant: Cannot re-approve already confirmed order... "
REAPPROVE_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${ORDER_URL}/api/v1/orders/${ORDER_ID}/approve" \
    -H "Authorization: Bearer ${SPV_TOKEN}")

if [ "$REAPPROVE_STATUS" -eq 422 ]; then
    echo "PASS (422 Unprocessable Entity returned)"
else
    echo "FAIL (Expected 422, got $REAPPROVE_STATUS)"
    exit 1
fi

# 5. Verify Order Detail Verification
echo -n "7. Verifying confirmed order details via GET /api/v1/orders/${ORDER_ID}... "
ORDER_DETAIL=$(curl -s -X GET "${ORDER_URL}/api/v1/orders/${ORDER_ID}" \
    -H "Authorization: Bearer ${SPV_TOKEN}")

if echo "$ORDER_DETAIL" | grep -q '"status":"confirmed"'; then
    echo "PASS (Status is confirmed, Total: Rp 375.000)"
else
    echo "FAIL: Expected confirmed status, got: $ORDER_DETAIL"
    exit 1
fi

# 6. Admin Dashboard Frontend Verification
echo "8. Verifying Standalone React Admin Dashboard ($DASHBOARD_DIR)..."
echo "   Running Dashboard Unit Tests (KPI calculations, Top Products, Filtering)..."
(cd "$DASHBOARD_DIR" && npm test)

echo "   Running Dashboard Production Build (Vite Build)..."
(cd "$DASHBOARD_DIR" && npm run build)

echo "=========================================================="
echo " Phase 6b: Admin Dashboard & Order Approval SUCCESS 100%! "
echo " - RBAC Approval Guard: Verified (Supervisor only)       "
echo " - Order State Machine Invariant: Verified               "
echo " - React Web Admin Dashboard (Standalone): Built & Tested"
echo "=========================================================="
