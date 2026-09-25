#!/usr/bin/env bash
set -e

BASE_URL="http://localhost:8081"

echo "=========================================================="
echo "RouteForce Phase 3: Order & Product Core Verification Test"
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
echo "✅ Sales Rep authenticated."

# 2. Login as Western Sales Rep (for authorization testing)
echo ""
echo "2. Authenticating as Sales Rep West (sales.west@routeforce.local)..."
WEST_RESP=$(curl -s -X POST "${BASE_URL}/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"sales.west@routeforce.local","password":"Password123!"}')

WEST_TOKEN=$(echo "$WEST_RESP" | grep -o '"Token":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$WEST_TOKEN" ]; then
  WEST_TOKEN=$(echo "$WEST_RESP" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
fi
echo "✅ Sales Rep West authenticated."

# 3. Test Product Catalog
echo ""
echo "3. Testing GET /api/v1/products (Master Product Catalog)..."
PROD_RESP=$(curl -s -X GET "${BASE_URL}/api/v1/products" \
  -H "Authorization: Bearer ${SALES_TOKEN}")

if echo "$PROD_RESP" | grep -q "SKU-MGO-2L" && echo "$PROD_RESP" | grep -q "SKU-BRS-5K"; then
  echo "✅ Active product catalog retrieved successfully with seeded products!"
else
  echo "❌ Expected products not found in catalog: $PROD_RESP"
  exit 1
fi

# 4. Create Order via REST
echo ""
echo "4. Creating Order via REST (POST /api/v1/orders)..."
STORE_ID="c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33" # Toko Berkah Jaya
PROD_MINYAK="d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44" # Minyak 38.000
PROD_GULA="d2eebc99-9c0b-4ef8-bb6d-6bb9bd380a46"   # Gula 18.000

CREATE_RESP=$(curl -s -w "\n%{http_code}" -X POST "${BASE_URL}/api/v1/orders" \
  -H "Authorization: Bearer ${SALES_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{
    \"store_id\": \"${STORE_ID}\",
    \"channel\": \"field_visit\",
    \"items\": [
      {\"product_id\": \"${PROD_MINYAK}\", \"qty\": 2, \"notes\": \"2 botol minyak\"},
      {\"product_id\": \"${PROD_GULA}\", \"qty\": 3, \"notes\": \"3 bungkus gula\"}
    ]
  }")

HTTP_CODE=$(echo "$CREATE_RESP" | tail -n 1)
BODY=$(echo "$CREATE_RESP" | sed '$d')

if [ "$HTTP_CODE" -eq 201 ]; then
  ORDER_ID=$(echo "$BODY" | grep -o '"OrderID":"[^"]*' | cut -d'"' -f4 || true)
  if [ -z "$ORDER_ID" ]; then
    ORDER_ID=$(echo "$BODY" | grep -o '"order_id":"[^"]*' | cut -d'"' -f4)
  fi
  echo "✅ Order created successfully! HTTP 201, Order ID: $ORDER_ID"
else
  echo "❌ Create Order failed! Status: $HTTP_CODE, Body: $BODY"
  exit 1
fi

# 5. Get Order Details & Verify Price Snapshots
echo ""
echo "5. Verifying Order Details & Price Snapshots (GET /api/v1/orders/${ORDER_ID})..."
DETAIL_RESP=$(curl -s -X GET "${BASE_URL}/api/v1/orders/${ORDER_ID}" \
  -H "Authorization: Bearer ${SALES_TOKEN}")

echo "   Order response: $DETAIL_RESP"
if echo "$DETAIL_RESP" | grep -q "130000" && echo "$DETAIL_RESP" | grep -q "38000" && echo "$DETAIL_RESP" | grep -q "18000"; then
  echo "✅ Order detail and price snapshots verified (Total: Rp 130.000; Item prices: 38.000 & 18.000)"
else
  echo "❌ Price snapshot or total mismatch! Response: $DETAIL_RESP"
  exit 1
fi

# 6. Update Pending Order Items
echo ""
echo "6. Updating Order Items while status is 'pending' (PUT /api/v1/orders/${ORDER_ID})..."
PROD_BERAS="d1eebc99-9c0b-4ef8-bb6d-6bb9bd380a45" # Beras 75.000

UPDATE_RESP=$(curl -s -w "\n%{http_code}" -X PUT "${BASE_URL}/api/v1/orders/${ORDER_ID}" \
  -H "Authorization: Bearer ${SALES_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{
    \"items\": [
      {\"product_id\": \"${PROD_MINYAK}\", \"qty\": 1, \"notes\": \"Diskon 1 botol\"},
      {\"product_id\": \"${PROD_BERAS}\", \"qty\": 1, \"notes\": \"Tambah 1 karung beras\"}
    ]
  }")

UPDATE_CODE=$(echo "$UPDATE_RESP" | tail -n 1)
UPDATE_BODY=$(echo "$UPDATE_RESP" | sed '$d')

# Expected new total: 1x 38.000 + 1x 75.000 = 113.000
if [ "$UPDATE_CODE" -eq 200 ] && echo "$UPDATE_BODY" | grep -q "113000"; then
  echo "✅ Order items successfully updated! New Total: Rp 113.000"
else
  echo "❌ Update Order failed! Code: $UPDATE_CODE, Body: $UPDATE_BODY"
  exit 1
fi

# 7. List Orders with Query Filter
echo ""
echo "7. Testing GET /api/v1/orders with store_id filter..."
LIST_RESP=$(curl -s -X GET "${BASE_URL}/api/v1/orders?store_id=${STORE_ID}" \
  -H "Authorization: Bearer ${SALES_TOKEN}")

if echo "$LIST_RESP" | grep -q "${ORDER_ID}"; then
  echo "✅ Created order found in filtered list!"
else
  echo "❌ Order not found in filtered list! Response: $LIST_RESP"
  exit 1
fi

# 8. Cancel Order
echo ""
echo "8. Cancelling Order (POST /api/v1/orders/${ORDER_ID}/cancel)..."
CANCEL_RESP=$(curl -s -w "\n%{http_code}" -X POST "${BASE_URL}/api/v1/orders/${ORDER_ID}/cancel" \
  -H "Authorization: Bearer ${SALES_TOKEN}")

CANCEL_CODE=$(echo "$CANCEL_RESP" | tail -n 1)
if [ "$CANCEL_CODE" -eq 200 ]; then
  echo "✅ Order successfully cancelled (HTTP 200 OK)"
else
  echo "❌ Cancel Order failed! Code: $CANCEL_CODE, Body: $CANCEL_RESP"
  exit 1
fi

# 9. Negative Validations
echo ""
echo "9. Testing Negative Validations:"

# 9a. Updating a cancelled order (Expected: 422 Unprocessable Entity)
echo "   a. Attempting to update a cancelled order..."
CANC_UPD_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X PUT "${BASE_URL}/api/v1/orders/${ORDER_ID}" \
  -H "Authorization: Bearer ${SALES_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"items\": [{\"product_id\": \"${PROD_MINYAK}\", \"qty\": 1}]}")

if [ "$CANC_UPD_STATUS" -eq 422 ]; then
  echo "      ✅ Blocked with HTTP 422 Unprocessable Entity"
else
  echo "      ❌ Expected HTTP 422, got: $CANC_UPD_STATUS"
  exit 1
fi

# 9b. Unauthorized sales rep accessing other rep's order (Expected: 403 Forbidden)
echo "   b. Sales Rep West trying to access East rep's order..."
UNAUTH_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X GET "${BASE_URL}/api/v1/orders/${ORDER_ID}" \
  -H "Authorization: Bearer ${WEST_TOKEN}")

if [ "$UNAUTH_STATUS" -eq 403 ]; then
  echo "      ✅ Blocked with HTTP 403 Forbidden"
else
  echo "      ❌ Expected HTTP 403, got: $UNAUTH_STATUS"
  exit 1
fi

# 9c. Missing Bearer Token (Expected: 401 Unauthorized)
echo "   c. Unauthenticated request to /api/v1/orders..."
NO_AUTH_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X GET "${BASE_URL}/api/v1/orders")
if [ "$NO_AUTH_STATUS" -eq 401 ]; then
  echo "      ✅ Blocked with HTTP 401 Unauthorized"
else
  echo "      ❌ Expected HTTP 401, got: $NO_AUTH_STATUS"
  exit 1
fi

echo ""
echo "=========================================================="
echo "🎉 ALL PHASE 3 ORDER & PRODUCT CORE TESTS PASSED!"
echo "=========================================================="
