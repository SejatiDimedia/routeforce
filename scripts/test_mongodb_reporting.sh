#!/usr/bin/env bash
set -euo pipefail

# RouteForce — Phase 7: MongoDB Product Catalog & Territory Sales Reporting Verification Script
ORDER_URL="http://localhost:8081"
MONGO_CONTAINER="routeforce-mongodb"
MONGO_DB="routeforce"
PERIOD="2026-09"

echo "=========================================================="
echo " Starting RouteForce Phase 7: MongoDB Reporting & Catalog"
echo "=========================================================="

# 0. Healthchecks
echo -n "1. Checking OrderService health... "
ORDER_HEALTH=$(curl -s "${ORDER_URL}/healthz" || true)
if echo "$ORDER_HEALTH" | grep -q "healthy"; then
    echo "OK ($ORDER_HEALTH)"
else
    echo "FAILED ($ORDER_HEALTH)"
    exit 1
fi

echo -n "2. Checking MongoDB connectivity... "
MONGO_PING=$(docker exec -i "${MONGO_CONTAINER}" mongosh "${MONGO_DB}" --quiet --eval "JSON.stringify(db.runCommand({ ping: 1 }))" || true)
if echo "$MONGO_PING" | grep -q '"ok":1'; then
    echo "OK (MongoDB active)"
else
    echo "FAILED ($MONGO_PING)"
    exit 1
fi

# 1. Authenticate Actors
echo -n "3. Authenticating Sales Rep (sales@routeforce.local)... "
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

echo -n "4. Authenticating Supervisor (supervisor@routeforce.local)... "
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

# 2. Test Product Catalog (Flexible Schema in MongoDB)
echo "5. Testing Product Catalog endpoint (GET /api/v1/catalog/products)..."
CATALOG_RESP=$(curl -s -X GET "${ORDER_URL}/api/v1/catalog/products" \
    -H "Authorization: Bearer ${SALES_TOKEN}")

if echo "$CATALOG_RESP" | grep -q "packaging_variants"; then
    echo "   -> PASS: Catalog contains packaging variants"
else
    echo "   -> FAIL: Catalog response missing packaging_variants: $CATALOG_RESP"
    exit 1
fi

if echo "$CATALOG_RESP" | grep -q "active_promos"; then
    echo "   -> PASS: Catalog contains active promos"
else
    echo "   -> FAIL: Catalog response missing active_promos: $CATALOG_RESP"
    exit 1
fi

# Verify in MongoDB collection product_catalog
echo -n "6. Verifying MongoDB collection 'product_catalog'... "
CATALOG_COUNT=$(docker exec -i "${MONGO_CONTAINER}" mongosh "${MONGO_DB}" --quiet --eval "db.product_catalog.countDocuments()")
if [ "$CATALOG_COUNT" -ge 1 ]; then
    echo "OK ($CATALOG_COUNT products stored in MongoDB)"
else
    echo "FAILED: Count is $CATALOG_COUNT"
    exit 1
fi

# 3. RBAC Enforcement on Territory Reports
echo "7. Testing RBAC on Territory Sales Reports (GET /api/v1/reports/territory)..."
echo -n "   - Sales Rep access (should be 403 Forbidden)... "
FORBIDDEN_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X GET "${ORDER_URL}/api/v1/reports/territory?period=${PERIOD}" \
    -H "Authorization: Bearer ${SALES_TOKEN}")

if [ "$FORBIDDEN_STATUS" -eq 403 ]; then
    echo "PASS (403 Forbidden received)"
else
    echo "FAIL (Expected 403, got $FORBIDDEN_STATUS)"
    exit 1
fi

echo -n "   - Supervisor access (should be 200 OK)... "
SUPERVISOR_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X GET "${ORDER_URL}/api/v1/reports/territory?period=${PERIOD}" \
    -H "Authorization: Bearer ${SPV_TOKEN}")

if [ "$SUPERVISOR_STATUS" -eq 200 ]; then
    echo "PASS (200 OK received)"
else
    echo "FAIL (Expected 200, got $SUPERVISOR_STATUS)"
    exit 1
fi

# 4. Detailed Territory Sales Report Content
echo "8. Fetching Territory Sales Report for period ${PERIOD}..."
REPORT_RESP=$(curl -s -X GET "${ORDER_URL}/api/v1/reports/territory?period=${PERIOD}" \
    -H "Authorization: Bearer ${SPV_TOKEN}")

echo "   Report JSON preview:"
echo "$REPORT_RESP" | head -n 30

if echo "$REPORT_RESP" | grep -q "total_orders"; then
    echo "   -> PASS: Report contains total_orders"
else
    echo "   -> FAIL: Report missing total_orders"
    exit 1
fi

if echo "$REPORT_RESP" | grep -q "total_revenue"; then
    echo "   -> PASS: Report contains total_revenue"
else
    echo "   -> FAIL: Report missing total_revenue"
    exit 1
fi

if echo "$REPORT_RESP" | grep -q "top_products"; then
    echo "   -> PASS: Report contains top_products"
else
    echo "   -> FAIL: Report missing top_products"
    exit 1
fi

if echo "$REPORT_RESP" | grep -q "store_coverage"; then
    echo "   -> PASS: Report contains store_coverage"
else
    echo "   -> FAIL: Report missing store_coverage"
    exit 1
fi

# 5. Verify Report Persistence in MongoDB
echo -n "9. Verifying MongoDB collection 'sales_report_by_territory'... "
REPORT_COUNT=$(docker exec -i "${MONGO_CONTAINER}" mongosh "${MONGO_DB}" --quiet --eval "db.sales_report_by_territory.countDocuments()")
if [ "$REPORT_COUNT" -ge 1 ]; then
    echo "OK ($REPORT_COUNT reports stored in MongoDB)"
else
    echo "FAILED: Count is $REPORT_COUNT"
    exit 1
fi

echo "   Inspecting stored report document from MongoDB:"
docker exec -i "${MONGO_CONTAINER}" mongosh "${MONGO_DB}" --quiet --eval "JSON.stringify(db.sales_report_by_territory.findOne(), null, 2)" | head -n 35

echo "=========================================================="
echo " Phase 7: MongoDB Reporting & Catalog Verification SUCCESS"
echo "=========================================================="
