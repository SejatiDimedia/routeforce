import http from 'k6/http';
import { check } from 'k6';

export const BASE_URL = __ENV.BASE_URL || 'http://localhost:8081';

/**
 * Perform login to obtain JWT Bearer token
 */
export function login(email = 'sales1@routeforce.local', password = 'Password123!') {
  const payload = JSON.stringify({ email, password });
  const params = {
    headers: { 'Content-Type': 'application/json' },
  };

  const res = http.post(`${BASE_URL}/api/v1/auth/login`, payload, params);
  const success = check(res, {
    'login status is 200': (r) => r.status === 200,
    'login returned token': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body && !!body.Token;
      } catch (e) {
        return false;
      }
    },
  });

  if (!success) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.body}`);
  }

  const data = JSON.parse(res.body);
  return {
    token: data.Token,
    staffId: data.StaffID,
    territoryId: data.TerritoryID,
  };
}

/**
 * Fetch available stores for the logged-in sales rep
 */
export function getAssignedStores(token) {
  const params = {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  };
  const res = http.get(`${BASE_URL}/api/v1/routes/today`, params);
  if (res.status !== 200) {
    throw new Error(`Failed to fetch routes/today: ${res.status} ${res.body}`);
  }
  const body = JSON.parse(res.body);
  return body.stores || [];
}

/**
 * Fetch active products
 */
export function getProducts(token) {
  const params = {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  };
  const res = http.get(`${BASE_URL}/api/v1/products`, params);
  if (res.status !== 200) {
    throw new Error(`Failed to fetch products: ${res.status} ${res.body}`);
  }
  return JSON.parse(res.body);
}

/**
 * Simple pseudo-UUID generator for k6
 */
export function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Pick random item from array
 */
export function getRandomItem(items) {
  if (!items || items.length === 0) return null;
  return items[Math.floor(Math.random() * items.length)];
}
