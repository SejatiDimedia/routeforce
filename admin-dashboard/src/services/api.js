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

export async function approveOrder(orderId, token, reason = '') {
  const resp = await fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(orderId)}/approve`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ reason }),
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to approve order');
  }
  return data;
}

export async function rejectOrder(orderId, token, reason) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(orderId)}/reject`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ reason }),
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to reject order');
  }
  return data;
}

export async function getOrderAuditTrail(orderId, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(orderId)}/audit-trail`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to fetch audit trail');
  }
  return data;
}

export async function regenerateInvoice(orderId, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/orders/${encodeURIComponent(orderId)}/invoice/regenerate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to trigger invoice regeneration');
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

export async function getTerritories(token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/territories`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch territories');
  }
  return resp.json();
}

export async function getTerritoriesWithStats(token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/territories?stats=true`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch territories with statistics');
  }
  return resp.json();
}

export async function createTerritory(data, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/territories`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  const resJson = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(resJson.error || 'Failed to create territory');
  }
  return resJson;
}

export async function updateTerritory(id, data, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/territories/${id}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  const resJson = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(resJson.error || 'Failed to update territory');
  }
  return resJson;
}

export async function deleteTerritory(id, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/territories/${id}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const resJson = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(resJson.error || 'Failed to delete territory');
  }
  return resJson;
}

export async function getStaff(token, role = 'sales_rep') {
  const query = role ? `?role=${encodeURIComponent(role)}` : '';
  const resp = await fetch(`${API_BASE_URL}/api/v1/staff${query}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch staff');
  }
  return resp.json();
}

export async function createStore(storeData, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/stores`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(storeData),
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to create store');
  }
  return data;
}

export async function updateStore(storeId, updateData, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/stores/${encodeURIComponent(storeId)}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(updateData),
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to update store');
  }
  return data;
}

export async function deleteStore(storeId, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/stores/${encodeURIComponent(storeId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to delete store');
  }
  return data;
}

export async function getProducts(token, all = false) {
  const query = all ? '?all=true' : '';
  const resp = await fetch(`${API_BASE_URL}/api/v1/products${query}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch products');
  }
  return resp.json();
}

export async function createProduct(productData, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/products`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(productData),
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to create product');
  }
  return data;
}

export async function updateProduct(productId, updateData, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/products/${encodeURIComponent(productId)}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(updateData),
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to update product');
  }
  return data;
}

export async function deleteProduct(productId, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to delete product');
  }
  return data;
}

export async function getWarehouses(token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/warehouses`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch warehouses');
  }
  return resp.json();
}

export async function getWarehouseStocks(warehouseId, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/warehouses/${encodeURIComponent(warehouseId)}/stocks`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to fetch warehouse stocks');
  }
  return resp.json();
}

export async function adjustWarehouseStock(warehouseId, { productId, deltaQty, type, reason }, token) {
  const resp = await fetch(`${API_BASE_URL}/api/v1/warehouses/${encodeURIComponent(warehouseId)}/stocks/adjust`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      product_id: productId,
      delta_qty: Number(deltaQty),
      type: type || 'in',
      reason: reason || '',
    }),
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to adjust warehouse stock');
  }
  return data;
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
    throw new Error(data.error || 'Failed to record payment');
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
    throw new Error(err.error || 'Failed to fetch payment history');
  }
  return resp.json();
}

export async function getRouteTracking(salesRepId, date, token, threshold = 100) {
  const params = new URLSearchParams();
  if (salesRepId) params.append('sales_rep_id', salesRepId);
  if (date) params.append('date', date);
  if (threshold) params.append('threshold', threshold);

  const resp = await fetch(`${API_BASE_URL}/api/v1/routes/tracking?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to fetch route tracking');
  }
  return data;
}

// ==========================================
// Phase 12: Omnichannel Notification Service
// ==========================================
const NOTIFICATION_BASE_URL = typeof window !== 'undefined'
  ? (window.__NOTIFICATION_API_URL__ || 'http://localhost:3002')
  : 'http://localhost:3002';

export async function getNotifications(limit = 20) {
  const resp = await fetch(`${NOTIFICATION_BASE_URL}/api/v1/notifications?limit=${limit}`);
  if (!resp.ok) {
    throw new Error('Failed to fetch notifications');
  }
  return resp.json();
}

export async function markNotificationAsRead(id) {
  const resp = await fetch(`${NOTIFICATION_BASE_URL}/api/v1/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
  });
  if (!resp.ok) {
    throw new Error('Failed to mark notification as read');
  }
  return resp.json();
}

export async function markAllNotificationsAsRead() {
  const resp = await fetch(`${NOTIFICATION_BASE_URL}/api/v1/notifications/read-all`, {
    method: 'PATCH',
  });
  if (!resp.ok) {
    throw new Error('Failed to mark all notifications as read');
  }
  return resp.json();
}
