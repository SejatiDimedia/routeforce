import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';
import { BASE_URL, login, getAssignedStores, getProducts, getRandomItem } from './common.js';

// Custom metrics
const orderDuration = new Trend('order_create_duration', true);
const orderSuccessRate = new Rate('order_success_rate');
const orderCounter = new Counter('orders_created_total');

export const options = {
  stages: [
    { duration: '5s', target: 10 },   // Warm-up ramp to 10 VUs
    { duration: '15s', target: 30 },  // Sustained load with 30 VUs
    { duration: '10s', target: 50 },  // Peak spike to 50 concurrent VUs
    { duration: '5s', target: 0 },    // Cool-down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<600', 'p(99)<1200'], // Latency SLAs: p95 < 600ms, p99 < 1200ms
    'order_create_duration': ['p(95)<600', 'p(99)<1200'],
    'order_success_rate': ['rate>0.98'], // 98%+ success rate
  },
};

export function setup() {
  console.log('--- Initializing CreateOrder Stress Test Setup ---');
  // Login as sales rep #1
  const auth = login('sales1@routeforce.local', 'Password123!');
  const stores = getAssignedStores(auth.token);
  const products = getProducts(auth.token);

  console.log(`Setup complete. Logged in as ${auth.staffId}. Found ${stores.length} stores and ${products.length} products.`);
  return {
    token: auth.token,
    stores: stores.map((s) => s.id),
    products: products.map((p) => p.id),
  };
}

export default function (data) {
  const storeId = getRandomItem(data.stores);
  const prod1 = getRandomItem(data.products);
  const prod2 = getRandomItem(data.products);

  const items = [{ product_id: prod1, qty: Math.floor(Math.random() * 3) + 1 }];
  if (prod2 && prod2 !== prod1) {
    items.push({ product_id: prod2, qty: Math.floor(Math.random() * 2) + 1 });
  }

  const payload = JSON.stringify({
    store_id: storeId,
    channel: 'field_visit',
    items: items,
  });

  const params = {
    headers: {
      'Authorization': `Bearer ${data.token}`,
      'Content-Type': 'application/json',
    },
    tags: { name: 'CreateOrder' },
  };

  const startTime = Date.now();
  const res = http.post(`${BASE_URL}/api/v1/orders`, payload, params);
  const duration = Date.now() - startTime;
  orderDuration.add(duration);

  const isSuccess = check(res, {
    'order created status is 201': (r) => r.status === 201,
    'order has order_id': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body && !!body.order_id;
      } catch (e) {
        return false;
      }
    },
    'order has total_amount > 0': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body && body.total_amount > 0;
      } catch (e) {
        return false;
      }
    },
  });

  orderSuccessRate.add(isSuccess);
  if (isSuccess) {
    orderCounter.add(1);
  }

  sleep(0.1 + Math.random() * 0.2); // Jittered think time between 100ms-300ms
}
