import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { MapPin, MapPinOff, Navigation, ShoppingCart, CheckCircle, CheckCircle2, Clock, Banknote, X, Check, RefreshCw } from 'lucide-react';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';
import { formatCurrency, formatNumber } from '../lib/formatters.js';

export default function RouteScreen({ staff, onNavigateToCheckin, onNavigateToOrder, onNavigateToPayment }) {
  const [stores, setStores] = useState([]);
  const [visits, setVisits] = useState([]);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, store: null, visit: null });
  const [actionLoading, setActionLoading] = useState(false);
  const [isLoadingRoutes, setIsLoadingRoutes] = useState(true);
  const [toastMessage, setToastMessage] = useState(null);

  const loadData = useCallback(() => {
    const localStores = db.getStores(staff?.id);
    setStores(localStores);
    setVisits(db.getVisits());
    if (localStores.length > 0) {
      setIsLoadingRoutes(false);
    }
  }, [staff?.id]);

  useEffect(() => {
    loadData();

    // Sync latest routes & visits from server if online and token is available
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('rf_field_token') : null;
    if (token) {
      syncManager.setAuthToken(token);

      // Fetch routes
      fetch('/api/v1/routes/today', {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && Array.isArray(data.stores)) {
            db.syncStores(data.stores);
            setStores(db.getStores(staff?.id));
          }
        })
        .catch((err) => {
          console.warn('Could not sync routes from server, using offline cache:', err);
        })
        .finally(() => {
          setIsLoadingRoutes(false);
        });

      // Fetch today's visits from server to ensure checkin/checkout sync state
      fetch('/api/v1/visits/today', {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((todayVisits) => {
          if (Array.isArray(todayVisits)) {
            db.syncVisits(todayVisits);
            setVisits(db.getVisits());
          }
        })
        .catch((err) => {
          console.warn('Could not sync visits from server:', err);
        });

      // Fetch active product catalog for offline order taking
      fetch('/api/v1/products', {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((serverProducts) => {
          if (Array.isArray(serverProducts) && serverProducts.length > 0) {
            db.syncProducts(serverProducts);
          }
        })
        .catch((err) => {
          console.warn('Could not sync products from server:', err);
        });
    } else {
      setIsLoadingRoutes(false);
    }

    // Subscribe to syncManager updates
    const unsubscribe = syncManager.subscribe(() => {
      setVisits(db.getVisits());
    });
    return () => unsubscribe();
  }, [staff?.id, loadData]);

  const getStoreVisitStatus = (storeId) => {
    const storeVisits = visits.filter((v) => v.store_id === storeId);
    if (storeVisits.length === 0) return null;
    return storeVisits[0];
  };

  const handleOpenCheckoutConfirm = (store, visit) => {
    setConfirmModal({
      isOpen: true,
      store,
      visit,
    });
  };

  const handleConfirmCheckout = async () => {
    if (!confirmModal.visit) return;
    setActionLoading(true);

    try {
      const time = new Date().toISOString();
      await syncManager.checkoutVisitDirect(confirmModal.visit.id, time);

      // Refresh local view
      setVisits(db.getVisits());
      const storeName = confirmModal.store?.name || 'Store';
      setToastMessage(`Visit at ${storeName} marked as completed!`);
      setTimeout(() => setToastMessage(null), 3200);
    } catch (err) {
      console.error('Failed to checkout visit:', err);
    } finally {
      setActionLoading(false);
      setConfirmModal({ isOpen: false, store: null, visit: null });
    }
  };

  // Compute summary stats
  const totalStores = stores.length;
  let completedCount = 0;
  let inProgressCount = 0;
  let pendingCount = 0;

  stores.forEach((s) => {
    const v = getStoreVisitStatus(s.id);
    if (v && v.checkout_at_client) {
      completedCount++;
    } else if (v) {
      inProgressCount++;
    } else {
      pendingCount++;
    }
  });

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.contentContainer}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Today's Routes</Text>
          <Text style={styles.subtitle}>
            {totalStores} store(s) scheduled today • {staff?.territory_name || 'Bandung Territory'}
          </Text>
        </View>

        {/* Route Progress Stats Ribbon */}
        <View style={styles.ribbonContainer}>
          <View style={styles.ribbonItem}>
            <Text style={styles.ribbonLabel}>Target Stores</Text>
            <Text style={styles.ribbonValue}>{formatNumber(totalStores)}</Text>
          </View>
          <View style={styles.ribbonDivider} />
          <View style={styles.ribbonItem}>
            <Text style={[styles.ribbonLabel, { color: '#059669' }]}>Completed</Text>
            <Text style={[styles.ribbonValue, { color: '#059669' }]}>{formatNumber(completedCount)}</Text>
          </View>
          <View style={styles.ribbonDivider} />
          <View style={styles.ribbonItem}>
            <Text style={[styles.ribbonLabel, { color: '#0284c7' }]}>In Progress</Text>
            <Text style={[styles.ribbonValue, { color: '#0284c7' }]}>{formatNumber(inProgressCount)}</Text>
          </View>
          <View style={styles.ribbonDivider} />
          <View style={styles.ribbonItem}>
            <Text style={[styles.ribbonLabel, { color: '#d97706' }]}>Pending</Text>
            <Text style={[styles.ribbonValue, { color: '#d97706' }]}>{formatNumber(pendingCount)}</Text>
          </View>
        </View>

        {/* Store List / States */}
        {isLoadingRoutes && stores.length === 0 ? (
          <View style={styles.stateContainer}>
            <ActivityIndicator size="large" color="#0284c7" />
            <Text style={styles.stateTitle}>Loading Visit Routes...</Text>
            <Text style={styles.stateSubtitle}>Fetching store routes from server and local cache.</Text>
          </View>
        ) : stores.length === 0 ? (
          <View style={styles.stateContainer}>
            <View style={styles.stateIconCircle}>
              <MapPinOff size={32} color="#64748b" />
            </View>
            <Text style={styles.stateTitle}>No Scheduled Visits</Text>
            <Text style={styles.stateSubtitle}>
              No stores scheduled for your territory ({staff?.territory_name || 'Assigned'}) today.
            </Text>
            <TouchableOpacity style={styles.stateActionBtn} onPress={loadData}>
              <RefreshCw size={15} color="#ffffff" />
              <Text style={styles.stateActionBtnText}>Reload Routes</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.list}>
            {stores.map((store, index) => {
              const visit = getStoreVisitStatus(store.id);
              const isCheckedIn = !!visit;
              const isCompleted = isCheckedIn && !!visit.checkout_at_client;
              const isInProgress = isCheckedIn && !isCompleted;

              return (
                <View key={store.id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.storeBadge}>
                      <Text style={styles.badgeText}>#{index + 1}</Text>
                    </View>
                    <View style={styles.storeInfo}>
                      <Text style={styles.storeName}>{store.name}</Text>
                      <View style={styles.addressRow}>
                        <MapPin size={13} color="#0284c7" />
                        <Text style={styles.storeAddress}>{store.address}</Text>
                      </View>
                    </View>

                    {/* Visit Status Badge */}
                    {isCompleted ? (
                      <View style={styles.statusCompleted}>
                        <CheckCircle size={14} color="#059669" />
                        <Text style={styles.statusCompletedText}>Completed</Text>
                      </View>
                    ) : isInProgress ? (
                      <View style={styles.statusInProgress}>
                        <Clock size={13} color="#0284c7" />
                        <Text style={styles.statusInProgressText}>In Progress</Text>
                      </View>
                    ) : (
                      <View style={styles.statusPending}>
                        <Clock size={13} color="#d97706" />
                        <Text style={styles.statusPendingText}>Pending Visit</Text>
                      </View>
                    )}
                  </View>

                  {/* Metadata Row */}
                  <View style={styles.metaRow}>
                    <Text style={styles.metaText}>
                      Credit Limit: <Text style={styles.metaHighlight}>{formatCurrency(store.credit_limit)}</Text>
                    </Text>
                    <Text style={styles.metaText}>
                      GPS: {store.latitude.toFixed(4)}, {store.longitude.toFixed(4)}
                    </Text>
                  </View>

                  {/* Action Buttons Row */}
                  <View style={styles.actionRow}>
                    {/* Button 1: Check-in / Complete (Check-out) / Completed (Done) */}
                    {!isCheckedIn ? (
                      <TouchableOpacity
                        style={[styles.btn, styles.btnCheckin]}
                        onPress={() => onNavigateToCheckin(store)}
                      >
                        <Navigation size={14} color="#0284c7" />
                        <Text style={[styles.btnText, styles.btnTextCheckin]}>Check-in</Text>
                      </TouchableOpacity>
                    ) : isInProgress ? (
                      <TouchableOpacity
                        style={[styles.btn, styles.btnCheckout]}
                        onPress={() => handleOpenCheckoutConfirm(store, visit)}
                      >
                        <CheckCircle2 size={14} color="#ffffff" />
                        <Text style={[styles.btnText, styles.btnTextCheckout]}>Complete</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={[styles.btn, styles.btnCompletedDone]}>
                        <CheckCircle size={14} color="#059669" />
                        <Text style={[styles.btnText, styles.btnTextDone]}>Completed</Text>
                      </View>
                    )}

                    {/* Button 2: Order */}
                    <TouchableOpacity
                      style={[styles.btn, styles.btnOrder]}
                      onPress={() => onNavigateToOrder(store, visit)}
                    >
                      <ShoppingCart size={14} color="#ffffff" />
                      <Text style={styles.btnOrderText}>Order</Text>
                    </TouchableOpacity>

                    {/* Button 3: Collect Payment */}
                    <TouchableOpacity
                      style={[styles.btn, styles.btnCollect]}
                      onPress={() => onNavigateToPayment?.(store)}
                    >
                      <Banknote size={14} color="#059669" />
                      <Text style={styles.btnCollectText}>Collect</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Floating Success Toast */}
      {toastMessage && (
        <View style={styles.toastContainer}>
          <View style={styles.toastCard}>
            <Check size={16} color="#ffffff" />
            <Text style={styles.toastText}>{toastMessage}</Text>
          </View>
        </View>
      )}

      {/* Checkout Confirmation Modal Overlay */}
      {confirmModal.isOpen && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconWrap}>
              <CheckCircle2 size={26} color="#059669" />
            </View>

            <Text style={styles.modalTitle}>Complete Visit?</Text>
            <Text style={styles.modalStoreName}>{confirmModal.store?.name}</Text>
            <Text style={styles.modalSubtitle}>
              Records visit end time and marks route status as Completed on the admin map.
            </Text>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setConfirmModal({ isOpen: false, store: null, visit: null })}
                disabled={actionLoading}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleConfirmCheckout}
                disabled={actionLoading}
              >
                {actionLoading ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <CheckCircle2 size={16} color="#ffffff" />
                    <Text style={styles.modalConfirmText}>Yes, Complete</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
    position: 'relative',
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
  },

  // Ribbon Summary
  ribbonContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
  },
  ribbonItem: {
    flex: 1,
    alignItems: 'center',
  },
  ribbonLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  ribbonValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 2,
  },
  ribbonDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#e2e8f0',
  },

  list: {
    gap: 14,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  storeBadge: {
    backgroundColor: '#eff6ff',
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  badgeText: {
    color: '#0284c7',
    fontWeight: '800',
    fontSize: 12,
  },
  storeInfo: {
    flex: 1,
  },
  storeName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  storeAddress: {
    fontSize: 12,
    color: '#64748b',
  },

  // Status Badges
  statusCompleted: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusCompletedText: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '700',
  },
  statusInProgress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusInProgressText: {
    fontSize: 11,
    color: '#0284c7',
    fontWeight: '700',
  },
  statusPending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusPendingText: {
    fontSize: 11,
    color: '#d97706',
    fontWeight: '700',
  },

  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    marginTop: 12,
    paddingTop: 10,
  },
  metaText: {
    fontSize: 11,
    color: '#64748b',
  },
  metaHighlight: {
    color: '#0f172a',
    fontWeight: '600',
  },

  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 8,
  },
  btnCheckin: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  btnCheckout: {
    backgroundColor: '#059669',
    borderWidth: 1,
    borderColor: '#047857',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
  },
  btnCompletedDone: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  btnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  btnTextCheckin: {
    color: '#0284c7',
  },
  btnTextCheckout: {
    color: '#ffffff',
  },
  btnTextDone: {
    color: '#059669',
  },
  btnOrder: {
    backgroundColor: '#0284c7',
  },
  btnOrderText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  btnCollect: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  btnCollectText: {
    color: '#059669',
    fontSize: 12,
    fontWeight: '700',
  },

  // Toast
  toastContainer: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 9999,
  },
  toastCard: {
    backgroundColor: '#0f172a',
    borderRadius: 24,
    paddingVertical: 10,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  toastText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },

  // Modal
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    zIndex: 99999,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
  },
  modalIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#ecfdf5',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  modalStoreName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0284c7',
    marginTop: 4,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 18,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
    width: '100%',
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '600',
  },
  modalConfirmBtn: {
    flex: 1.3,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  modalConfirmText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },

  // State Containers (Empty & Loading)
  stateContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginVertical: 12,
  },
  stateIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
    maxWidth: 280,
  },
  stateActionBtn: {
    marginTop: 18,
    backgroundColor: '#0284c7',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stateActionBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
});
