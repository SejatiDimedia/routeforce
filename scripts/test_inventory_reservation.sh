#!/usr/bin/env bash
set -euo pipefail

# RouteForce — Phase 4 Inventory & Reservation Lock Verification Script
ORDER_URL="http://localhost:8081"
INVENTORY_URL="http://localhost:8082"
WAREHOUSE_ID="e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a51" # Gudang Utama Bandung Timur
PRODUCT_MINYAK="d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44" # Minyak Goreng Sania 2L
STORE_ID="c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33" # Toko Berkah Jaya (Bandung Timur)

echo "=========================================================="
echo " Starting RouteForce Phase 4: Inventory & Reservation Lock"
echo "=========================================================="

# 0. Healthchecks
echo -n "Checking OrderService health... "
ORDER_HEALTH=$(curl -s "${ORDER_URL}/healthz" || true)
if echo "$ORDER_HEALTH" | grep -q "healthy"; then
    echo "OK ($ORDER_HEALTH)"
else
    echo "FAILED ($ORDER_HEALTH)"
    exit 1
fi

echo -n "Checking InventoryService health... "
INV_HEALTH=$(curl -s "${INVENTORY_URL}/health" || true)
if echo "$INV_HEALTH" | grep -q "ok"; then
    echo "OK ($INV_HEALTH)"
else
    echo "FAILED ($INV_HEALTH)"
    exit 1
fi

# Reset test stock state for idempotent test execution
docker exec -i routeforce-postgres psql -U postgres -d routeforce -c "DELETE FROM stock_reservation; DELETE FROM stock_mutation WHERE reference_order_id IS NOT NULL; UPDATE warehouse_stock SET current_stock = 100 WHERE id = 'f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a61';" >/dev/null 2>&1 || true

# 1. Login Sales Rep
echo -n "Authenticating Sales Rep (sales@routeforce.local)... "
LOGIN_RESP=$(curl -s -X POST "${ORDER_URL}/api/v1/auth/login" \
    -H "Content-Type: application/json" \
    -d '{"email":"sales@routeforce.local","password":"Password123!"}')
TOKEN=$(echo "$LOGIN_RESP" | grep -o '"Token":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$TOKEN" ]; then
    TOKEN=$(echo "$LOGIN_RESP" | grep -o '"token":"[^"]*' | cut -d'"' -f4 || true)
fi
if [ -n "$TOKEN" ]; then
    echo "SUCCESS (JWT acquired)"
else
    echo "FAILED"
    echo "$LOGIN_RESP"
    exit 1
fi

# 2. Check Initial Stocks
echo "Fetching initial stock in Gudang Utama Bandung Timur..."
INITIAL_STOCKS=$(curl -s "${INVENTORY_URL}/api/v1/inventory/warehouses/${WAREHOUSE_ID}/stocks")
echo "Warehouse Stocks: $INITIAL_STOCKS"

# Extract Minyak Goreng stock ID and initial available stock
STOCK_ID=$(echo "$INITIAL_STOCKS" | grep -o '{"id":"[^"]*","warehouse_id":"'"${WAREHOUSE_ID}"'","product_id":"'"${PRODUCT_MINYAK}"'"' | cut -d'"' -f4)
echo "Identified Minyak Goreng Stock ID: $STOCK_ID"

# 3. Test 1: Order Creation Triggers Automatic Stock Reservation Lock
echo -e "\n[Test 1] Creating Order with 10 units of Minyak Goreng..."
ORDER_RESP=$(curl -s -X POST "${ORDER_URL}/api/v1/orders" \
    -H "Authorization: Bearer ${TOKEN}" \
    -H "Content-Type: application/json" \
    -d '{
        "store_id": "'"${STORE_ID}"'",
        "channel": "field_visit",
        "items": [
            {"product_id": "'"${PRODUCT_MINYAK}"'", "qty": 10, "notes": "Pesanan Toko Berkah"}
        ]
    }')
echo "Order Created Response: $ORDER_RESP"
ORDER_ID=$(echo "$ORDER_RESP" | grep -o '"order_id":"[^"]*' | cut -d'"' -f4)
ORDER_STATUS=$(echo "$ORDER_RESP" | grep -o '"status":"[^"]*' | cut -d'"' -f4)

if [ "$ORDER_STATUS" != "pending" ]; then
    echo "ERROR: Expected order status 'pending' with active reservation, got: $ORDER_STATUS"
    exit 1
fi
echo "Order $ORDER_ID created in pending status."

# Check Inventory Stock: Current physical stock must be intact (100), Reserved = 10, Available = 90
AFTER_ORDER_STOCKS=$(curl -s "${INVENTORY_URL}/api/v1/inventory/warehouses/${WAREHOUSE_ID}/stocks")
echo "Stock after reservation: $AFTER_ORDER_STOCKS"
if echo "$AFTER_ORDER_STOCKS" | grep -q '"reserved_stock":10'; then
    echo "PASS: Reserved stock is 10."
else
    echo "ERROR: Reserved stock mismatch. Full response: $AFTER_ORDER_STOCKS"
    exit 1
fi

# 4. Test 2: Insufficient Stock Guard (Attempt to order more than available)
echo -e "\n[Test 2] Attempting to order 95 units (only 90 available)..."
OVER_RESP=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "${ORDER_URL}/api/v1/orders" \
    -H "Authorization: Bearer ${TOKEN}" \
    -H "Content-Type: application/json" \
    -d '{
        "store_id": "'"${STORE_ID}"'",
        "channel": "field_visit",
        "items": [
            {"product_id": "'"${PRODUCT_MINYAK}"'", "qty": 95, "notes": "Overselling attempt"}
        ]
    }')
OVER_BODY=$(echo "$OVER_RESP" | sed -e 's/HTTP_STATUS:.*//g')
OVER_CODE=$(echo "$OVER_RESP" | grep "HTTP_STATUS:" | cut -d':' -f2)

echo "Response Code: $OVER_CODE, Body: $OVER_BODY"
if [ "$OVER_CODE" -eq 422 ] || echo "$OVER_BODY" | grep -iq "insufficient"; then
    echo "PASS: Overselling rejected with insufficient stock error."
else
    echo "ERROR: Expected HTTP 422 / insufficient stock, got $OVER_CODE"
    exit 1
fi

# 5. Test 3: TTL Expiration Simulation
echo -e "\n[Test 3] Simulating TTL Expiration (Short 2-second reservation lease)..."
TTL_ORDER_ID="01HZYEXPIRATIONTEST00000000"
RESERVE_RESP=$(curl -s -X POST "${INVENTORY_URL}/api/v1/inventory/reserve" \
    -H "Content-Type: application/json" \
    -d '{
        "order_id": "'"${TTL_ORDER_ID}"'",
        "warehouse_id": "'"${WAREHOUSE_ID}"'",
        "items": [{"product_id": "'"${PRODUCT_MINYAK}"'", "qty": 5}],
        "ttl_seconds": 2
    }')
echo "Short TTL Reserve Response: $RESERVE_RESP"

echo "Waiting 3 seconds for reservation lease to expire..."
sleep 3

# Attempt to confirm expired reservation
CONFIRM_EXPIRED_RESP=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "${INVENTORY_URL}/api/v1/inventory/confirm" \
    -H "Content-Type: application/json" \
    -d '{"order_id": "'"${TTL_ORDER_ID}"'"}')
CONF_CODE=$(echo "$CONFIRM_EXPIRED_RESP" | grep "HTTP_STATUS:" | cut -d':' -f2)
CONF_BODY=$(echo "$CONFIRM_EXPIRED_RESP" | sed -e 's/HTTP_STATUS:.*//g')

echo "Expired Confirm Response: Code $CONF_CODE, Body: $CONF_BODY"
if echo "$CONF_BODY" | grep -iq "expired"; then
    echo "PASS: Expired reservation rejected from confirmation."
else
    echo "ERROR: Expired reservation was not rejected! Code $CONF_CODE, Body: $CONF_BODY"
    exit 1
fi

# 6. Test 4: Warehouse Confirmation & Audit Trail Mutation
echo -e "\n[Test 4] Warehouse confirms picking for Order $ORDER_ID..."
CONFIRM_RESP=$(curl -s -X POST "${INVENTORY_URL}/api/v1/inventory/confirm" \
    -H "Content-Type: application/json" \
    -d '{"order_id": "'"${ORDER_ID}"'"}')
echo "Confirmation Response: $CONFIRM_RESP"
if echo "$CONFIRM_RESP" | grep -q '"success":true'; then
    echo "PASS: Stock confirmation succeeded."
else
    echo "ERROR: Confirmation failed: $CONFIRM_RESP"
    exit 1
fi

# Verify physical stock is deducted (100 -> 90) and reserved is cleared (0)
CONFIRMED_STOCKS=$(curl -s "${INVENTORY_URL}/api/v1/inventory/warehouses/${WAREHOUSE_ID}/stocks")
echo "Stock after confirmation: $CONFIRMED_STOCKS"
if echo "$CONFIRMED_STOCKS" | grep -q '"current_stock":90'; then
    echo "PASS: Physical stock deducted to 90."
else
    echo "ERROR: Physical stock mismatch. Expected 90, got: $CONFIRMED_STOCKS"
    exit 1
fi

# Check Stock Mutation Audit Trail
echo "Checking stock_mutation audit trail for stock $STOCK_ID..."
MUTATIONS=$(curl -s "${INVENTORY_URL}/api/v1/inventory/stocks/${STOCK_ID}/mutations")
echo "Mutations: $MUTATIONS"
if echo "$MUTATIONS" | grep -q '"type":"out"' && echo "$MUTATIONS" | grep -q "\"reference_order_id\":\"${ORDER_ID}\""; then
    echo "PASS: Audit trail correctly recorded 'out' mutation referencing Order $ORDER_ID."
else
    echo "ERROR: Audit trail missing expected mutation record. Got: $MUTATIONS"
    exit 1
fi

# 7. Test 5: Order Cancellation Releases Reservation
echo -e "\n[Test 5] Testing Order Cancellation Releases Reservation..."
CANCEL_TEST_ORDER=$(curl -s -X POST "${ORDER_URL}/api/v1/orders" \
    -H "Authorization: Bearer ${TOKEN}" \
    -H "Content-Type: application/json" \
    -d '{
        "store_id": "'"${STORE_ID}"'",
        "channel": "field_visit",
        "items": [
            {"product_id": "'"${PRODUCT_MINYAK}"'", "qty": 15, "notes": "Order to cancel"}
        ]
    }')
CANCEL_ORDER_ID=$(echo "$CANCEL_TEST_ORDER" | grep -o '"order_id":"[^"]*' | cut -d'"' -f4)
echo "Created Order to Cancel: $CANCEL_ORDER_ID"

# Verify stock reserved is now 15
INTER_STOCKS=$(curl -s "${INVENTORY_URL}/api/v1/inventory/warehouses/${WAREHOUSE_ID}/stocks")
echo "Intermediate Stock: $INTER_STOCKS"
if ! echo "$INTER_STOCKS" | grep -q '"reserved_stock":15'; then
    echo "ERROR: Expected 15 reserved units before cancel, got: $INTER_STOCKS"
    exit 1
fi

# Cancel the order
echo "Cancelling order $CANCEL_ORDER_ID..."
CANCEL_RESP=$(curl -s -X POST "${ORDER_URL}/api/v1/orders/${CANCEL_ORDER_ID}/cancel" \
    -H "Authorization: Bearer ${TOKEN}")
echo "Cancel Response: $CANCEL_RESP"

# Verify reservation was released (reserved stock back to 0, available restored to 90)
RELEASED_STOCKS=$(curl -s "${INVENTORY_URL}/api/v1/inventory/warehouses/${WAREHOUSE_ID}/stocks")
echo "Stock after cancellation: $RELEASED_STOCKS"
if echo "$RELEASED_STOCKS" | grep -q '"reserved_stock":0' && echo "$RELEASED_STOCKS" | grep -q '"available_stock":90'; then
    echo "PASS: Reservation released successfully upon cancellation."
else
    echo "ERROR: Stock reservation not released. Response: $RELEASED_STOCKS"
    exit 1
fi

echo "=========================================================="
echo " ALL PHASE 4 INVENTORY & RESERVATION TESTS PASSED 100%! "
echo "=========================================================="
