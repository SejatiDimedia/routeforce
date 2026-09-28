import test from 'node:test';
import assert from 'node:assert/strict';
import { generateULID } from '../src/lib/ulid.js';
import { db } from '../src/lib/database.js';

test('ULID Generator produces valid 26-character sortable ULIDs', () => {
  const ulid1 = generateULID();
  const ulid2 = generateULID(Date.now() + 100);

  assert.equal(ulid1.length, 26, 'ULID must be exactly 26 characters');
  assert.equal(ulid2.length, 26, 'ULID must be exactly 26 characters');
  assert.match(ulid1, /^[0123456789ABCDEFGHJKMNPQRSTVWXYZ]{26}$/, 'ULID must use Crockford Base32');
  assert.ok(ulid1 < ulid2, 'Later timestamp must produce lexicographically larger ULID');
});

test('Offline Database initializes with cached catalog and stores', () => {
  const stores = db.getStores();
  const products = db.getProducts();

  assert.ok(stores.length >= 4, 'Must have 4 cached stores');
  assert.ok(products.length >= 3, 'Must have at least 3 cached sembako products');
  assert.equal(stores[0].name, 'Toko Berkah Jaya');
  assert.equal(products[0].name, 'Minyak Goreng Sania 2L');

  // Test sales rep route filtering (1 Sales Rep handles multiple stores)
  const budiStores = db.getStores('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22');
  assert.equal(budiStores.length, 3, 'Budi Sales must have 3 stores assigned in East Bandung');
  assert.deepEqual(
    budiStores.map((s) => s.name).sort(),
    ['Toko Berkah Jaya', 'Toko Sinar Jaya', 'Toko Sumber Rejeki'].sort()
  );

  const agusStores = db.getStores('b4eebc99-9c0b-4ef8-bb6d-6bb9bd380a26');
  assert.equal(agusStores.length, 1, 'Agus Sales must have 1 store assigned in West Bandung');
  assert.equal(agusStores[0].name, 'Toko Mandiri Sejahtera');
});

test('Store-and-forward: Enqueue offline visits and orders', () => {
  db.clearAllData();

  const visitULID = generateULID();
  const visit = db.createVisit({
    id: visitULID,
    store_id: 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33',
    sales_rep_id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
    checkin_at_client: new Date().toISOString(),
    checkin_lat: -6.8912,
    checkin_lng: 107.5982,
  });

  assert.equal(visit.id, visitULID);
  assert.equal(visit.status, 'pending_sync');

  // Enqueue 5 orders in offline simulation (PRD Section 11 requirement)
  const orderIds = [];
  for (let i = 1; i <= 5; i++) {
    const orderULID = generateULID(Date.now() + i * 10);
    orderIds.push(orderULID);
    db.createOrder(
      {
        id: orderULID,
        store_id: 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33',
        sales_rep_id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
        visit_id: visitULID,
        total_amount: 38000 * i,
        created_at_client: new Date().toISOString(),
      },
      [
        {
          product_id: 'd0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44',
          product_name: 'Minyak Goreng Sania 2L',
          qty: i,
          price_at_order: 38000,
        },
      ]
    );
  }

  const queue = db.getPendingQueue();
  assert.equal(queue.length, 6, 'Must have 1 visit + 5 orders in pending sync queue');

  // Mark 4 orders as synced, 1 as conflict
  db.markSynced('visit', visitULID);
  for (let i = 0; i < 4; i++) {
    db.markSynced('order', orderIds[i]);
  }
  db.markConflict('order', orderIds[4], 'insufficient_stock');

  const remaining = db.getPendingQueue();
  assert.equal(remaining.length, 0, 'No pending items should remain unprocessed');

  const conflicts = db.getConflicts();
  assert.equal(conflicts.length, 1, 'Conflict must be recorded in local conflict log');
  assert.equal(conflicts[0].entity_id, orderIds[4]);
  assert.equal(conflicts[0].reason, 'insufficient_stock');
  assert.equal(conflicts[0].resolution_required, true);
});

test('Visit lifecycle: check-in, active visit tracking, and check-out (Selesai Kunjungan)', () => {
  db.clearAllData();

  const storeId = 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33';
  const repId = 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22';
  const visitULID = generateULID();

  // 1. Perform Check-in
  const checkinTime = new Date().toISOString();
  const visit = db.createVisit({
    id: visitULID,
    store_id: storeId,
    sales_rep_id: repId,
    checkin_at_client: checkinTime,
    checkin_lat: -6.8912,
    checkin_lng: 107.5982,
  });

  assert.equal(visit.id, visitULID);
  assert.equal(visit.checkout_at_client, undefined);

  // 2. Verify active visit is tracked
  const active = db.getActiveVisit(repId, storeId);
  assert.ok(active, 'Active visit should be found before checkout');
  assert.equal(active.id, visitULID);

  // 3. Perform Check-out (Selesai Kunjungan)
  const checkoutTime = new Date(Date.now() + 15 * 60000).toISOString();
  const checkedOut = db.checkoutVisit(visitULID, checkoutTime);

  assert.ok(checkedOut, 'Checkout should succeed');
  assert.equal(checkedOut.checkout_at_client, checkoutTime);

  // 4. Verify visit is no longer active
  const activeAfter = db.getActiveVisit(repId, storeId);
  assert.equal(activeAfter, undefined, 'No active visit should exist after checkout');

  // 5. Verify sync payload contains checkout_at_client
  const queue = db.getPendingQueue();
  const visitQueue = queue.find((q) => q.entity_type === 'visit' && q.entity_id === visitULID);
  assert.ok(visitQueue, 'Visit queue entry should exist');
  assert.equal(visitQueue.payload.checkout_at_client, checkoutTime);
});

test('Payment collection: record payment locally and retrieve by order/store', () => {
  db.clearAllData();

  const storeId = 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33';
  const orderId = 'ord-test-pay-01';
  const idempotencyKey = `pay-${orderId}-${generateULID()}`;

  const payment = db.createPayment({
    id: generateULID(),
    order_id: orderId,
    store_id: storeId,
    sales_rep_id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
    amount: 150000,
    method: 'cash',
    status: 'success',
    idempotency_key: idempotencyKey,
  });

  assert.equal(payment.order_id, orderId);
  assert.equal(payment.amount, 150000);
  assert.equal(payment.method, 'cash');
  assert.equal(payment.idempotency_key, idempotencyKey);

  const byStore = db.getPaymentsByStoreId(storeId);
  assert.equal(byStore.length, 1);
  assert.equal(byStore[0].id, payment.id);

  const byOrder = db.getPaymentsByOrderId(orderId);
  assert.equal(byOrder.length, 1);
  assert.equal(byOrder[0].id, payment.id);
});

test('Payment collection: automatically updates order payment status and excludes paid orders from billable', () => {
  db.clearAllData();

  const storeId = 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33';
  const order1Id = 'ord-test-01';
  const order2Id = 'ord-test-02';

  // Create 2 orders: 1 for 100,000 and 1 for 50,000
  db.createOrder(
    {
      id: order1Id,
      store_id: storeId,
      sales_rep_id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
      total_amount: 100000,
    },
    []
  );

  db.createOrder(
    {
      id: order2Id,
      store_id: storeId,
      sales_rep_id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
      total_amount: 50000,
    },
    []
  );

  let orders = db.getOrders();
  assert.equal(orders.length, 2);
  assert.equal(orders[0].payment_status, 'unpaid');
  assert.equal(orders[1].payment_status, 'unpaid');

  // Pay order1 in full (100,000)
  db.createPayment({
    id: generateULID(),
    order_id: order1Id,
    store_id: storeId,
    amount: 100000,
    method: 'cash',
    status: 'success',
  });

  // Verify order1 is marked as paid
  orders = db.getOrders();
  const order1 = orders.find((o) => o.id === order1Id);
  assert.equal(order1.payment_status, 'paid');
  assert.equal(order1.remaining_amount, 0);

  // Filter billable orders (must EXCLUDE order1!)
  const billable = orders.filter((o) => o.payment_status !== 'paid');
  assert.equal(billable.length, 1, 'Only unpaid orders must remain in billable list');
  assert.equal(billable[0].id, order2Id);
});

test('Product catalog synchronization updates master products and filters inactive items', () => {
  const mockServerProducts = [
    { id: 'p1', sku: 'SKU-01', name: 'Product 1', base_price: 15000, category: 'Beverage', is_active: true },
    { id: 'p2', sku: 'SKU-02', name: 'Product 2', base_price: 25000, category: 'Snack', is_active: true },
    { id: 'p3', sku: 'SKU-03', name: 'Product 3 (Inactive)', base_price: 35000, category: 'Snack', is_active: false },
  ];

  const synced = db.syncProducts(mockServerProducts);
  assert.equal(synced.length, 2, 'Only active products should be cached in field app');
  assert.equal(synced[0].name, 'Product 1');
  assert.equal(synced[1].name, 'Product 2');
  assert.equal(db.getProducts().length, 2);
});


