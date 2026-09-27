/**
 * RouteForce OrderService API Client for Admin Dashboard
 */

const API_BASE_URL = typeof window !== 'undefined'
  ? (window.__API_URL__ || '')
  : 'http://localhost:8081';

export async function login(email, password) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Login failed');
  }

  const staff = data.Staff || data.staff || {
    id: data.StaffID || data.staff_id || '',
    name: data.Name || data.name || email,
    email: data.Email || data.email || email,
    role: data.Role || data.role || 'supervisor',
    territory_id: data.TerritoryID || data.territory_id || '',
  };

  return {
    token: data.Token || data.token,
    staff,
  };
}

export async function getProfile(token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/staff/profile`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    throw new Error('Failed to fetch profile');
  }
  return resp.json();
}

export async function getTerritoryReports(period, token) {
  const query = period ? `?period=${encodeURIComponent(period)}` : '';
  const resp = await fetch(`${API_BASE_URL}/api/v1/reports/territory${query}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch territory reports');
  }
  return resp.json();
}

export async function getOrders(token, status = '') {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  const resp = await fetch(`${API_BASE_URL}/api/v1/orders${query}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch orders');
  }
  return resp.json();
}

export async function getOrder(orderId, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(orderId)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch order details');
  }
  return resp.json();
}

export async function approveOrder(orderId, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(orderId)}/approve`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to approve order');
  }
  return data;
}

export async function cancelOrder(orderId, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to cancel order');
  }
  return data;
}

export async function getStores(token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/stores`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch stores');
  }
  return resp.json();
}

export async function collectPayment({ orderId, amount, method, idempotencyKey }, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/payments/collect`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({
      order_id: orderId,
      amount: Number(amount),
      method,
      idempotency_key: idempotencyKey,
    }),
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Gagal mencatat pembayaran');
  }
  return data;
}

export async function getOrderPayments(orderId, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/payments/orders/${encodeURIComponent(orderId)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengambil riwayat pembayaran');
  }
  return resp.json();
}

