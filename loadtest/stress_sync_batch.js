import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';
import { BASE_URL, login, getAssignedStores, getProducts, getRandomItem, uuidv4 } from './common.js';

// Custom metrics
const syncDuration = new Trend('batch_sync_duration', true);
const syncSuccessRate = new Rate('batch_sync_success_rate');
const syncItemsCounter = new Counter('synced_items_total');

export const options = {
  stages: [
    { duration: '5s', target: 10 },   // Warm-up ramp to 10 reps syncing
    { duration: '15s', target: 25 },  // Sustained sync storm (25 concurrent reps)
    { duration: '10s', target: 40 },  // Peak surge (40 concurrent reps)
    { duration: '5s', target: 0 },    // Cool-down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<800', 'p(99)<1500'],
    'batch_sync_duration': ['p(95)<800', 'p(99)<1500'],
    'batch_sync_success_rate': ['rate>0.98'],
  },
};

export function setup() {
  console.log('--- Initializing Batch Sync Stress Test Setup ---');
  const auth = login('sales2@routeforce.local', 'Password123!');
  const stores = getAssignedStores(auth.token);
  const products = getProducts(auth.token);

  console.log(`Setup complete. Found ${stores.length} stores and ${products.length} products.`);
  return {
    token: auth.token,
    stores: stores.map((s) => s.id),
    products: products.map((p) => p.id),
  };
}

export default function (data) {
  const deviceId = `device-${__VU}-${__ITER % 5}`; // Simulates 5 devices per VU
  const storeId = getRandomItem(data.stores);
  const prod1 = getRandomItem(data.products);
  const prod2 = getRandomItem(data.products);

  const visitLocalId = `visit-${uuidv4().substring(0, 8)}`;
  const orderLocalId = `order-${uuidv4().substring(0, 8)}`;

  // Construct batch payload
  const payload = JSON.stringify({
    device_id: deviceId,
    visits: [
      {
        local_id: visitLocalId,
        store_id: storeId,
        checkin_at_client: new Date().toISOString(),
        checkin_lat: -6.8912 + (Math.random() - 0.5) * 0.01,
        checkin_lng: 107.5982 + (Math.random() - 0.5) * 0.01,
      },
    ],
    orders: [
      {
        local_id: orderLocalId,
        store_id: storeId,
        visit_local_id: visitLocalId,
        created_at_client: new Date().toISOString(),
        items: [
          { product_id: prod1, qty: 1 },
          { product_id: prod2 || prod1, qty: 2 },
        ],
      },
    ],
  });

  const params = {
    headers: {
      'Authorization': `Bearer ${data.token}`,
      'Content-Type': 'application/json',
    },
    tags: { name: 'BatchSync' },
  };

  const startTime = Date.now();
  const res = http.post(`${BASE_URL}/api/v1/sync/batch`, payload, params);
  const duration = Date.now() - startTime;
  syncDuration.add(duration);

  const isSuccess = check(res, {
    'sync status is 200 or 207': (r) => r.status === 200 || r.status === 207,
    'sync response contains synced_visits': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body && Array.isArray(body.synced_visits) && body.synced_visits.length > 0;
      } catch (e) {
        return false;
      }
    },
    'sync response contains synced_orders': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body && Array.isArray(body.synced_orders) && body.synced_orders.length > 0;
      } catch (e) {
        return false;
      }
    },
  });

  syncSuccessRate.add(isSuccess);
  if (isSuccess) {
    syncItemsCounter.add(2); // 1 visit + 1 order
  }

  // Test idempotency: 20% of the time, immediately replay the exact same batch to test idempotent handling
  if (Math.random() < 0.20) {
    const replayRes = http.post(`${BASE_URL}/api/v1/sync/batch`, payload, params);
    check(replayRes, {
      'replay idempotency status is 200 or 207': (r) => r.status === 200 || r.status === 207,
    });
  }

  sleep(0.15 + Math.random() * 0.2);
}
