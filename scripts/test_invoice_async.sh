#!/usr/bin/env bash
set -euo pipefail

# RouteForce — Async Invoice & Surat Jalan PDF Generation Verification Test
BASE_URL="http://localhost:8081"
OUTPUT_DIR="/tmp/routeforce_invoices"
mkdir -p "$OUTPUT_DIR"

echo "=========================================================="
echo " RouteForce: Asynchronous Invoice PDF Generation Test     "
echo " (Outbox Pattern -> RabbitMQ -> Consumer -> gofpdf)       "
echo "=========================================================="

# 1. Healthcheck
echo -n "1. Checking OrderService health... "
HEALTH_RESP=$(curl -s "${BASE_URL}/healthz" || true)
if echo "$HEALTH_RESP" | grep -q "healthy"; then
  echo "OK"
else
  echo "FAILED ($HEALTH_RESP)"
  echo "Pastikan service order-service sudah dijalankan!"
  exit 1
fi

# 2. Login Sales Rep
echo -n "2. Authenticating Sales Rep (sales@routeforce.local)... "
SALES_LOGIN=$(curl -s -X POST "${BASE_URL}/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"sales@routeforce.local","password":"Password123!"}')

SALES_TOKEN=$(echo "$SALES_LOGIN" | grep -o '"Token":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$SALES_TOKEN" ]; then
  SALES_TOKEN=$(echo "$SALES_LOGIN" | grep -o '"token":"[^"]*' | cut -d'"' -f4 || true)
fi

if [ -n "$SALES_TOKEN" ]; then
  echo "OK (JWT token acquired)"
else
  echo "FAILED: $SALES_LOGIN"
  exit 1
fi

# 3. Login Supervisor
echo -n "3. Authenticating Supervisor (supervisor@routeforce.local)... "
SUP_LOGIN=$(curl -s -X POST "${BASE_URL}/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"supervisor@routeforce.local","password":"Password123!"}')

SUP_TOKEN=$(echo "$SUP_LOGIN" | grep -o '"Token":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$SUP_TOKEN" ]; then
  SUP_TOKEN=$(echo "$SUP_LOGIN" | grep -o '"token":"[^"]*' | cut -d'"' -f4 || true)
fi

if [ -n "$SUP_TOKEN" ]; then
  echo "OK (Supervisor token acquired)"
else
  echo "FAILED: $SUP_LOGIN"
  exit 1
fi

# 4. Create Order
echo ""
echo "4. Creating new Order as Sales Rep (POST /api/v1/orders)..."
STORE_ID="c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33" # Toko Berkah Jaya
PROD_MINYAK="d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44" # Minyak Goreng
PROD_BERAS="d1eebc99-9c0b-4ef8-bb6d-6bb9bd380a45"  # Beras Premium

CREATE_RESP=$(curl -s -w "\n%{http_code}" -X POST "${BASE_URL}/api/v1/orders" \
  -H "Authorization: Bearer ${SALES_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{
    \"store_id\": \"${STORE_ID}\",
    \"channel\": \"field_visit\",
    \"status\": \"pending\",
    \"items\": [
      {\"product_id\": \"${PROD_MINYAK}\", \"qty\": 2, \"notes\": \"Botol 2 Liter\"},
      {\"product_id\": \"${PROD_BERAS}\", \"qty\": 1, \"notes\": \"Karung 5 Kg\"}
    ]
  }")

CREATE_CODE=$(echo "$CREATE_RESP" | tail -n 1)
CREATE_BODY=$(echo "$CREATE_RESP" | sed '$d')

if [ "$CREATE_CODE" -ne 201 ]; then
  echo "❌ Failed to create order! HTTP $CREATE_CODE: $CREATE_BODY"
  exit 1
fi

ORDER_ID=$(echo "$CREATE_BODY" | grep -o '"order_id":"[^"]*' | cut -d'"' -f4 || true)
if [ -z "$ORDER_ID" ]; then
  ORDER_ID=$(echo "$CREATE_BODY" | grep -o '"id":"[^"]*' | cut -d'"' -f4)
fi
ORDER_TOTAL=$(echo "$CREATE_BODY" | grep -o '"total_amount":[0-9.]*' | cut -d':' -f2)
echo "✅ Order created successfully!"
echo "   - Order ID     : ${ORDER_ID}"
echo "   - Total Amount : Rp ${ORDER_TOTAL}"

# 5. Approve Order (Triggers Outbox -> RabbitMQ event)
echo ""
echo "5. Approving Order as Supervisor (POST /api/v1/orders/${ORDER_ID}/approve)..."
APPROVE_RESP=$(curl -s -w "\n%{http_code}" -X POST "${BASE_URL}/api/v1/orders/${ORDER_ID}/approve" \
  -H "Authorization: Bearer ${SUP_TOKEN}")

APPROVE_CODE=$(echo "$APPROVE_RESP" | tail -n 1)
APPROVE_BODY=$(echo "$APPROVE_RESP" | sed '$d')

if [ "$APPROVE_CODE" -ne 200 ]; then
  echo "❌ Failed to approve order! HTTP $APPROVE_CODE: $APPROVE_BODY"
  exit 1
fi
echo "✅ Order approved! (Status changed to confirmed, Outbox event published)"

# 6. Wait for Asynchronous Worker
echo ""
echo "6. Waiting for background RabbitMQ consumer to process invoice generation..."
MAX_ATTEMPTS=10
ATTEMPT=1
INVOICE_READY=false

while [ $ATTEMPT -le $MAX_ATTEMPTS ]; do
  sleep 1
  META_RESP=$(curl -s -w "\n%{http_code}" -X GET "${BASE_URL}/api/v1/orders/${ORDER_ID}/invoice" \
    -H "Authorization: Bearer ${SALES_TOKEN}")

  META_CODE=$(echo "$META_RESP" | tail -n 1)
  META_BODY=$(echo "$META_RESP" | sed '$d')

  if [ "$META_CODE" -eq 200 ] && echo "$META_BODY" | grep -q '"status":"ready"'; then
    INVOICE_READY=true
    echo "✅ Invoice generated and ready on attempt ${ATTEMPT}!"
    echo "   Response: $META_BODY"
    break
  else
    echo "   [Attempt ${ATTEMPT}/${MAX_ATTEMPTS}] Status not ready yet (HTTP ${META_CODE}), waiting 1s..."
  fi
  ATTEMPT=$((ATTEMPT + 1))
done

if [ "$INVOICE_READY" = false ]; then
  echo "❌ Timed out waiting for invoice status 'ready'. Last response: $META_BODY"
  exit 1
fi

# 7. Download and Verify PDF
echo ""
echo "7. Downloading Invoice PDF (GET /api/v1/orders/${ORDER_ID}/invoice/download)..."
PDF_FILE="${OUTPUT_DIR}/INV_${ORDER_ID}.pdf"
HTTP_CODE=$(curl -s -w "%{http_code}" -o "$PDF_FILE" -X GET "${BASE_URL}/api/v1/orders/${ORDER_ID}/invoice/download" \
  -H "Authorization: Bearer ${SALES_TOKEN}")

if [ "$HTTP_CODE" -ne 200 ]; then
  echo "❌ Failed to download PDF! HTTP $HTTP_CODE"
  exit 1
fi

# 8. Check PDF File Integrity
FILE_SIZE=$(wc -c < "$PDF_FILE" | tr -d ' ')
PDF_HEADER=$(head -c 4 "$PDF_FILE")

echo "✅ PDF successfully downloaded!"
echo "   - Saved to   : ${PDF_FILE}"
echo "   - File Size  : ${FILE_SIZE} bytes"
echo "   - Header     : ${PDF_HEADER}"

if [ "$PDF_HEADER" = "%PDF" ] && [ "$FILE_SIZE" -gt 1000 ]; then
  echo "✅ Valid PDF document confirmed (%PDF magic header verified)."
else
  echo "❌ Invalid PDF format or empty file."
  exit 1
fi

echo ""
echo "=========================================================="
echo "🎉 ALL ASYNCHRONOUS INVOICE GENERATION TESTS PASSED!"
echo "=========================================================="
