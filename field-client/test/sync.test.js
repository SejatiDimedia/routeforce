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

  assert.ok(stores.length >= 2, 'Must have at least 2 cached stores');
  assert.ok(products.length >= 3, 'Must have at least 3 cached sembako products');
  assert.equal(stores[0].name, 'Toko Berkah Jaya');
  assert.equal(products[0].name, 'Minyak Goreng Sania 2L');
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
