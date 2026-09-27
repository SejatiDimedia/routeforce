import http from 'k6/http';
import { check } from 'k6';
import { Counter, Rate } from 'k6/metrics';
import { BASE_URL, login } from './common.js';

// Dedicated metrics for the race condition
const successCounter = new Counter('race_success_orders');
const rejectedCounter = new Counter('race_insufficient_stock_orders');
const otherErrorCounter = new Counter('race_unexpected_errors');
const successRate = new Rate('race_success_rate');

// Test product and store configured for the race condition
// Store: Toko Berkah Jaya (Territory Bandung Timur -> Gudang Utama Bandung Timur)
const STORE_ID = 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33';
const PRODUCT_ID = 'f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a99'; // Dedicated Race Test Product (10 units stock)

export const options = {
  scenarios: {
    stock_race: {
      executor: 'shared-iterations',
      vus: 100,             // 100 concurrent virtual users
      iterations: 100,      // exactly 100 attempts in total
      maxDuration: '30s',
    },
  },
  thresholds: {
    // Exactly 10 out of 100 must succeed (10 units stock)
    'race_success_orders': ['count==10'],
    // Exactly 90 out of 100 must be rejected with 422 insufficient stock
    'race_insufficient_stock_orders': ['count==90'],
    // 0 unexpected errors
    'race_unexpected_errors': ['count==0'],
  },
};

export function setup() {
  console.log('--- Initializing Stock Race Condition Test ---');
  const auth = login('sales@routeforce.local', 'Password123!');
  console.log(`Race test setup complete. Using store ${STORE_ID} and product ${PRODUCT_ID}`);
  return {
    token: auth.token,
  };
}

export default function (data) {
  const payload = JSON.stringify({
    store_id: STORE_ID,
    channel: 'field_visit',
    items: [
      {
        product_id: PRODUCT_ID,
        qty: 1, // Request exactly 1 unit
      },
    ],
  });

  const params = {
    headers: {
      'Authorization': `Bearer ${data.token}`,
      'Content-Type': 'application/json',
    },
    tags: { name: 'StockRace' },
  };

  const res = http.post(`${BASE_URL}/api/v1/orders`, payload, params);

  if (res.status === 201) {
    successCounter.add(1);
    successRate.add(1);
    check(res, {
      'race order created (201)': (r) => r.status === 201,
    });
  } else if (res.status === 422) {
    rejectedCounter.add(1);
    successRate.add(0);
    check(res, {
      'race order rejected with 422 (insufficient stock)': (r) => {
        try {
          const body = JSON.parse(r.body);
          return r.status === 422 && body.error && body.error.includes('insufficient');
        } catch (e) {
          return false;
        }
      },
    });
  } else {
    otherErrorCounter.add(1);
    console.error(`Unexpected race status [${res.status}]: ${res.body}`);
  }
}

export function teardown() {
  console.log('--- Stock Race Condition Test Finished ---');
}
