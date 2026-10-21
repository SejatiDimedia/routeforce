/**
 * RouteForce Offline-First Database Layer
 * Implements local SQLite-compatible relational store with persistence across mobile & web.
 */

const STORAGE_KEY_PREFIX = 'rf_offline_db_';

// Default Master Data Cache (Synchronized on login/network available)
const SEED_STORES = [
  {
    id: 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33',
    name: 'Toko Berkah Jaya',
    address: 'Jl. Sukajadi No. 12, Bandung',
    latitude: -6.8912,
    longitude: 107.5982,
    credit_limit: 50000000,
    territory_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    assigned_sales_rep_id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
  },
  {
    id: 'c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a35',
    name: 'Toko Sinar Jaya',
    address: 'Jl. Antapani No. 45, Bandung',
    latitude: -6.9147,
    longitude: 107.6543,
    credit_limit: 40000000,
    territory_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    assigned_sales_rep_id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
  },
  {
    id: 'c3eebc99-9c0b-4ef8-bb6d-6bb9bd380a36',
    name: 'Toko Sumber Rejeki',
    address: 'Jl. A. Yani No. 120, Bandung',
    latitude: -6.9175,
    longitude: 107.6321,
    credit_limit: 25000000,
    territory_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    assigned_sales_rep_id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
  },
  {
    id: 'c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a34',
    name: 'Toko Mandiri Sejahtera',
    address: 'Jl. Raya Cimahi No. 88, Cimahi',
    latitude: -6.8821,
    longitude: 107.5432,
    credit_limit: 35000000,
    territory_id: 'a1eebc99-9c0b-4ef8-bb6d-6bb9bd380a12',
    assigned_sales_rep_id: 'b4eebc99-9c0b-4ef8-bb6d-6bb9bd380a26',
  },
];

const SEED_PRODUCTS = [
  {
    id: 'd0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44',
    sku: 'SKU-MGO-2L',
    name: 'Minyak Goreng Sania 2L',
    base_price: 38000,
    category: 'Sembako',
  },
  {
    id: 'd1eebc99-9c0b-4ef8-bb6d-6bb9bd380a45',
    sku: 'SKU-BRS-5K',
    name: 'Beras Ramos Premium 5kg',
    base_price: 75000,
    category: 'Sembako',
  },
  {
    id: 'd2eebc99-9c0b-4ef8-bb6d-6bb9bd380a46',
    sku: 'SKU-GLA-1K',
    name: 'Gula Pasir Gulaku 1kg',
    base_price: 18000,
    category: 'Sembako',
  },
];

class OfflineDatabase {
  constructor() {
    this.memoryStore = new Map();
    this.init();
  }

  _getStorage() {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    return null;
  }

  _getItem(table) {
    const storage = this._getStorage();
    if (storage) {
      const data = storage.getItem(STORAGE_KEY_PREFIX + table);
      return data ? JSON.parse(data) : null;
    }
    return this.memoryStore.get(table) || null;
  }

  _setItem(table, data) {
    const storage = this._getStorage();
    if (storage) {
      storage.setItem(STORAGE_KEY_PREFIX + table, JSON.stringify(data));
    }
    this.memoryStore.set(table, data);
  }

  init() {
    // 1. Initialize Stores
    const existingStores = this._getItem('stores') || [];
    if (existingStores.length === 0) {
      this._setItem('stores', SEED_STORES);
    } else {
      let changed = false;
      const mergedStores = [...existingStores];
      for (const seed of SEED_STORES) {
        const idx = mergedStores.findIndex((s) => s.id === seed.id);
        if (idx >= 0) {
          if (!mergedStores[idx].assigned_sales_rep_id && seed.assigned_sales_rep_id) {
            mergedStores[idx] = { ...mergedStores[idx], assigned_sales_rep_id: seed.assigned_sales_rep_id };
            changed = true;
          }
        } else {
          mergedStores.push(seed);
          changed = true;
        }
      }
      if (changed) {
        this._setItem('stores', mergedStores);
      }
    }

    // 2. Initialize Products
    if (!this._getItem('products')) {
      this._setItem('products', SEED_PRODUCTS);
    }

    // 3. Initialize Transaction Tables
    if (!this._getItem('visits')) this._setItem('visits', []);
    if (!this._getItem('orders')) this._setItem('orders', []);
    if (!this._getItem('order_items')) this._setItem('order_items', []);
    if (!this._getItem('sync_queue')) this._setItem('sync_queue', []);
    if (!this._getItem('conflicts')) this._setItem('conflicts', []);
    if (!this._getItem('payments')) this._setItem('payments', []);
  }

  // Master data queries
  getStores(salesRepId = null) {
    const stores = this._getItem('stores') || [];
    if (!salesRepId) {
      return stores;
    }
    return stores.filter((s) => s.assigned_sales_rep_id === salesRepId);
  }

  setStores(stores) {
    this._setItem('stores', stores);
  }

  syncStores(serverStores) {
    if (!Array.isArray(serverStores)) return this.getStores();
    const existingStores = this._getItem('stores') || [];
    const storeMap = new Map();
    existingStores.forEach((st) => storeMap.set(st.id, st));
    serverStores.forEach((st) => {
      const existing = storeMap.get(st.id) || {};
      storeMap.set(st.id, {
        ...existing,
        ...st,
        id: st.id,
        name: st.name,
        address: st.address,
        latitude: st.latitude,
        longitude: st.longitude,
        credit_limit: st.credit_limit,
        territory_id: st.territory_id,
        assigned_sales_rep_id: st.assigned_sales_rep_id || existing.assigned_sales_rep_id,
      });
    });
    const merged = Array.from(storeMap.values());
    this._setItem('stores', merged);
    return merged;
  }

  getProducts() {
    return this._getItem('products') || [];
  }

  setProducts(products) {
    this._setItem('products', products);
  }

  syncProducts(serverProducts) {
    if (!Array.isArray(serverProducts)) return this.getProducts();
    const formatted = serverProducts
      .map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        base_price: Number(p.base_price || 0),
        category: p.category || 'General',
        is_active: p.is_active !== undefined ? p.is_active : true,
      }))
      .filter((p) => p.is_active);

    this._setItem('products', formatted);
    return formatted;
  }

  // Visit operations
  createVisit(visit) {
    const visits = this._getItem('visits') || [];
    const newVisit = {
      ...visit,
      status: 'pending_sync',
      created_at: new Date().toISOString(),
    };
    visits.unshift(newVisit);
    this._setItem('visits', visits);

    // Enqueue to sync_queue
    this.enqueueSync('visit', newVisit.id, {
      local_id: newVisit.id,
      store_id: newVisit.store_id,
      checkin_at_client: newVisit.checkin_at_client,
      checkin_lat: newVisit.checkin_lat,
      checkin_lng: newVisit.checkin_lng,
    });

    return newVisit;
  }

  checkoutVisit(visitId, checkoutTime) {
    const visits = this._getItem('visits') || [];
    const visitIndex = visits.findIndex((v) => v.id === visitId);
    if (visitIndex === -1) return null;

    const time = checkoutTime || new Date().toISOString();
    const updatedVisit = {
      ...visits[visitIndex],
      checkout_at_client: time,
      status: 'pending_sync',
      updated_at: new Date().toISOString(),
    };
    visits[visitIndex] = updatedVisit;
    this._setItem('visits', visits);

    // Update existing pending queued visit payload or enqueue sync
    const queue = this._getItem('sync_queue') || [];
    const existingQueueItem = queue.find(
      (q) => q.entity_type === 'visit' && q.entity_id === visitId && q.status === 'pending'
    );
    if (existingQueueItem) {
      existingQueueItem.payload.checkout_at_client = time;
      this._setItem('sync_queue', queue);
    } else {
      this.enqueueSync('visit', updatedVisit.id, {
        local_id: updatedVisit.id,
        store_id: updatedVisit.store_id,
        checkin_at_client: updatedVisit.checkin_at_client,
        checkin_lat: updatedVisit.checkin_lat,
        checkin_lng: updatedVisit.checkin_lng,
        checkout_at_client: time,
      });
    }

    return updatedVisit;
  }

  getActiveVisit(salesRepId, storeId) {
    const visits = this._getItem('visits') || [];
    return visits.find(
      (v) =>
        (!salesRepId || v.sales_rep_id === salesRepId) &&
        (!storeId || v.store_id === storeId) &&
        !v.checkout_at_client
    );
  }

  syncVisits(serverVisits) {
    if (!Array.isArray(serverVisits)) return this.getVisits();
    const localVisits = this._getItem('visits') || [];
    const visitMap = new Map();
    localVisits.forEach((v) => visitMap.set(v.id, v));

    for (const sv of serverVisits) {
      const existing = visitMap.get(sv.id);
      if (existing) {
        visitMap.set(sv.id, {
          ...sv,
          ...existing,
          checkout_at_client: existing.checkout_at_client || sv.checkout_at_client || null,
          status: existing.status === 'pending_sync' ? 'pending_sync' : 'synced',
        });
      } else {
        visitMap.set(sv.id, {
          ...sv,
          status: 'synced',
        });
      }
    }

    const merged = Array.from(visitMap.values());
    this._setItem('visits', merged);
    return merged;
  }

  getVisits() {
    return this._getItem('visits') || [];
  }

  // Order operations
  createOrder(order, items) {
    const orders = this._getItem('orders') || [];
    const orderItems = this._getItem('order_items') || [];

    const newOrder = {
      ...order,
      status: 'pending_sync',
      created_at: new Date().toISOString(),
    };
    orders.unshift(newOrder);
    this._setItem('orders', orders);

    const savedItems = items.map((it, idx) => ({
      ...it,
      id: `${newOrder.id}-${idx + 1}`,
      order_id: newOrder.id,
    }));
    this._setItem('order_items', [...savedItems, ...orderItems]);

    // Enqueue to sync_queue
    this.enqueueSync('order', newOrder.id, {
      local_id: newOrder.id,
      store_id: newOrder.store_id,
      visit_local_id: newOrder.visit_id || undefined,
      created_at_client: newOrder.created_at_client,
      items: items.map((it) => ({
        product_id: it.product_id,
        qty: it.qty,
        notes: it.notes || '',
      })),
    });

    return newOrder;
  }

  getOrders() {
    const orders = this._getItem('orders') || [];
    const orderItems = this._getItem('order_items') || [];
    const payments = this._getItem('payments') || [];

    return orders.map((o) => {
      const orderPayments = payments.filter((p) => p.order_id === o.id);
      const totalPaid = orderPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const totalAmount = Number(o.total_amount || 0);

      let payStatus = o.payment_status;
      if (!payStatus || payStatus === 'unpaid') {
        if (totalPaid >= totalAmount && totalAmount > 0) {
          payStatus = 'paid';
        } else if (totalPaid > 0) {
          payStatus = 'partial';
        } else {
          payStatus = 'unpaid';
        }
      }

      return {
        ...o,
        payment_status: payStatus,
        paid_amount: o.paid_amount != null ? o.paid_amount : totalPaid,
        remaining_amount: o.remaining_amount != null ? o.remaining_amount : Math.max(0, totalAmount - totalPaid),
        items: orderItems.filter((i) => i.order_id === o.id),
      };
    });
  }

  syncOrders(serverOrders) {
    if (!Array.isArray(serverOrders)) return;
    const localOrders = this._getItem('orders') || [];
    const localOrderMap = new Map(localOrders.map((o) => [o.id, o]));

    for (const so of serverOrders) {
      const existing = localOrderMap.get(so.id);
      if (existing) {
        localOrderMap.set(so.id, {
          ...existing,
          ...so,
          status: existing.status === 'pending_sync' ? 'pending_sync' : so.status,
          payment_status: so.payment_status || existing.payment_status || 'unpaid',
        });
      } else {
        localOrderMap.set(so.id, {
          ...so,
          payment_status: so.payment_status || 'unpaid',
        });
      }
    }

    const merged = Array.from(localOrderMap.values());
    this._setItem('orders', merged);
    return merged;
  }

  // Sync queue operations
  enqueueSync(entityType, entityId, payload) {
    const queue = this._getItem('sync_queue') || [];
    queue.push({
      id: `queue-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      entity_type: entityType,
      entity_id: entityId,
      payload,
      status: 'pending',
      retry_count: 0,
      created_at: new Date().toISOString(),
    });
    this._setItem('sync_queue', queue);
  }

  getPendingQueue() {
    const queue = this._getItem('sync_queue') || [];
    return queue.filter((q) => q.status === 'pending');
  }

  markSynced(entityType, entityId) {
    // 1. Update queue status
    const queue = this._getItem('sync_queue') || [];
    const updatedQueue = queue.map((q) =>
      q.entity_id === entityId ? { ...q, status: 'synced', synced_at: new Date().toISOString() } : q
    );
    this._setItem('sync_queue', updatedQueue);

    // 2. Update entity status
    if (entityType === 'visit') {
      const visits = this._getItem('visits') || [];
      this._setItem(
        'visits',
        visits.map((v) => (v.id === entityId ? { ...v, status: 'synced', synced_at: new Date().toISOString() } : v))
      );
    } else if (entityType === 'order') {
      const orders = this._getItem('orders') || [];
      this._setItem(
        'orders',
        orders.map((o) => (o.id === entityId ? { ...o, status: 'synced', synced_at: new Date().toISOString() } : o))
      );
    } else if (entityType === 'payment') {
      const payments = this._getItem('payments') || [];
      this._setItem(
        'payments',
        payments.map((p) => (p.id === entityId ? { ...p, status: 'synced', synced_at: new Date().toISOString() } : p))
      );
    }
  }

  markConflict(entityType, entityId, reason) {
    // 1. Update queue
    const queue = this._getItem('sync_queue') || [];
    const updatedQueue = queue.map((q) =>
      q.entity_id === entityId ? { ...q, status: 'conflict', last_error: reason } : q
    );
    this._setItem('sync_queue', updatedQueue);

    // 2. Update entity status
    if (entityType === 'order') {
      const orders = this._getItem('orders') || [];
      this._setItem(
        'orders',
        orders.map((o) => (o.id === entityId ? { ...o, status: 'conflict', conflict_reason: reason } : o))
      );
    }

    // 3. Add to conflict logs
    const conflicts = this._getItem('conflicts') || [];
    conflicts.unshift({
      id: `conf-${Date.now()}`,
      entity_type: entityType,
      entity_id: entityId,
      reason,
      resolution_required: true,
      created_at: new Date().toISOString(),
    });
    this._setItem('conflicts', conflicts);
  }

  getConflicts() {
    return this._getItem('conflicts') || [];
  }

  clearConflicts() {
    this._setItem('conflicts', []);
  }

  removeConflict(conflictId) {
    const conflicts = this._getItem('conflicts') || [];
    const updated = conflicts.filter((c) => c.id !== conflictId);
    this._setItem('conflicts', updated);
  }

  // Payment operations
  createPayment(payment) {
    const payments = this._getItem('payments') || [];
    const newPayment = {
      ...payment,
      created_at: new Date().toISOString(),
    };
    payments.unshift(newPayment);
    this._setItem('payments', payments);

    // Update order status in orders store
    const orders = this._getItem('orders') || [];
    const orderIndex = orders.findIndex((o) => o.id === payment.order_id);
    if (orderIndex >= 0) {
      const order = orders[orderIndex];
      const orderPayments = payments.filter((p) => p.order_id === payment.order_id);
      const totalPaid = orderPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const totalAmount = Number(order.total_amount || 0);

      let newStatus = payment.order_payment_status;
      if (!newStatus) {
        if (totalPaid >= totalAmount && totalAmount > 0) {
          newStatus = 'paid';
        } else if (totalPaid > 0) {
          newStatus = 'partial';
        } else {
          newStatus = 'unpaid';
        }
      }

      orders[orderIndex] = {
        ...order,
        payment_status: newStatus,
        paid_amount: totalPaid,
        remaining_amount: Math.max(0, totalAmount - totalPaid),
      };
      this._setItem('orders', orders);
    }

    // Enqueue to sync_queue if offline / pending_sync
    if (newPayment.status === 'pending_sync') {
      this.enqueueSync('payment', newPayment.id, {
        order_id: newPayment.order_id,
        amount: newPayment.amount,
        method: newPayment.method,
        idempotency_key: newPayment.idempotency_key,
        notes: newPayment.notes || '',
      });
    }

    return newPayment;
  }

  getPayments() {
    return this._getItem('payments') || [];
  }

  getPaymentsByStoreId(storeId) {
    const payments = this._getItem('payments') || [];
    return payments.filter((p) => p.store_id === storeId);
  }

  getPaymentsByOrderId(orderId) {
    const payments = this._getItem('payments') || [];
    return payments.filter((p) => p.order_id === orderId);
  }

  clearAllData() {
    const storage = this._getStorage();
    if (storage) {
      storage.removeItem(STORAGE_KEY_PREFIX + 'visits');
      storage.removeItem(STORAGE_KEY_PREFIX + 'orders');
      storage.removeItem(STORAGE_KEY_PREFIX + 'order_items');
      storage.removeItem(STORAGE_KEY_PREFIX + 'sync_queue');
      storage.removeItem(STORAGE_KEY_PREFIX + 'conflicts');
      storage.removeItem(STORAGE_KEY_PREFIX + 'payments');
    }
    this.memoryStore.clear();
    this.init();
  }
}

export const db = new OfflineDatabase();
export default db;
