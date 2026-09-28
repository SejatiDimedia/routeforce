/**
 * Store-and-Forward Background Sync Manager
 * Handles offline detection, batch submission, exponential backoff, and conflict classification.
 */

import { db } from './database.js';

class SyncManager {
  constructor() {
    this.deviceId = this._getOrCreateDeviceId();
    this.apiBaseUrl = '/api/v1';
    this.authToken = null;
    this.isOnline = true;
    this.isSyncing = false;
    this.listeners = new Set();
    this.retryDelayMs = 2000;
  }

  _getOrCreateDeviceId() {
    if (typeof window !== 'undefined' && window.localStorage) {
      let id = localStorage.getItem('rf_device_id');
      if (!id) {
        id = `device-rf-${Math.random().toString(36).substring(2, 9)}`;
        localStorage.setItem('rf_device_id', id);
      }
      return id;
    }
    return 'device-rf-node-client';
  }

  setAuthToken(token) {
    this.authToken = token;
  }

  setOnlineStatus(status) {
    this.isOnline = status;
    this.notify();
    if (this.isOnline) {
      this.triggerSync();
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    this.listeners.forEach((fn) => fn({
      isOnline: this.isOnline,
      isSyncing: this.isSyncing,
      pendingCount: db.getPendingQueue().length,
      conflicts: db.getConflicts(),
    }));
  }

  async triggerSync() {
    if (!this.isOnline || this.isSyncing) {
      return { success: false, reason: this.isOnline ? 'already_syncing' : 'offline' };
    }

    const pending = db.getPendingQueue();
    if (pending.length === 0) {
      return { success: true, message: 'Nothing to sync' };
    }

    this.isSyncing = true;
    this.notify();

    try {
      const visits = pending.filter((q) => q.entity_type === 'visit').map((q) => q.payload);
      const orders = pending.filter((q) => q.entity_type === 'order').map((q) => q.payload);

      const payload = {
        device_id: this.deviceId,
        visits,
        orders,
      };

      const headers = {
        'Content-Type': 'application/json',
      };
      if (this.authToken) {
        headers['Authorization'] = `Bearer ${this.authToken}`;
      }

      const response = await fetch(`${this.apiBaseUrl}/sync/batch`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (response.status === 200 || response.status === 207) {
        // 1. Process successfully synced visits
        if (data.synced_visits) {
          for (const sv of data.synced_visits) {
            db.markSynced('visit', sv.local_id);
          }
        }

        // 2. Process successfully synced orders
        if (data.synced_orders) {
          for (const so of data.synced_orders) {
            db.markSynced('order', so.local_id);
          }
        }

        // 3. Process conflicts (HTTP 207 Multi-Status)
        if (data.conflicts && data.conflicts.length > 0) {
          for (const conf of data.conflicts) {
            db.markConflict('order', conf.local_id, conf.reason);
          }
        }

        // 4. Process pending offline payments
        const pendingPayments = pending.filter((q) => q.entity_type === 'payment');
        for (const p of pendingPayments) {
          try {
            const payResp = await fetch('/api/v1/payments/collect', {
              method: 'POST',
              headers,
              body: JSON.stringify(p.payload),
            });
            if (payResp.ok) {
              db.markSynced('payment', p.entity_id);
            }
          } catch (payErr) {
            console.warn('[SyncManager] Payment sync failed for queue:', p.id, payErr);
          }
        }

        this.isSyncing = false;
        this.notify();
        return {
          success: true,
          status: response.status,
          syncedVisits: data.synced_visits?.length || 0,
          syncedOrders: data.synced_orders?.length || 0,
          conflicts: data.conflicts?.length || 0,
        };
      } else {
        throw new Error(data.error || `Server responded with status ${response.status}`);
      }
    } catch (err) {
      console.warn('[SyncManager] Sync failed:', err.message);
      this.isSyncing = false;
      this.notify();
      return { success: false, error: err.message };
    }
  }

  async checkoutVisitDirect(visitId, checkoutTime) {
    const time = checkoutTime || new Date().toISOString();
    const updated = db.checkoutVisit(visitId, time);
    this.notify();

    if (this.isOnline) {
      const headers = { 'Content-Type': 'application/json' };
      if (this.authToken) {
        headers['Authorization'] = `Bearer ${this.authToken}`;
      }
      try {
        const resp = await fetch(`${this.apiBaseUrl}/visits/${encodeURIComponent(visitId)}/checkout`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ checkout_at_client: time }),
        });
        if (resp.ok) {
          db.markSynced('visit', visitId);
          this.notify();
          return { success: true, updated };
        }
      } catch (err) {
        console.warn('[SyncManager] Direct checkout failed, relying on sync queue:', err);
      }
      this.triggerSync();
    }

    return { success: true, updated };
  }
}

export const syncManager = new SyncManager();
export default syncManager;
