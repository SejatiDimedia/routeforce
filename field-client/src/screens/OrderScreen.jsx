import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { ShoppingBag, Plus, Minus, Check, ArrowLeft, Banknote, CheckCircle2 } from 'lucide-react';
import { generateULID } from '../lib/ulid.js';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';
import { formatCurrency, formatNumber } from '../lib/formatters.js';

export default function OrderScreen({ selectedStore, linkedVisit, staff, onBack, onComplete, onNavigateToPayment }) {
  const availableStores = db.getStores(staff?.id);
  const [store, setStore] = useState(selectedStore || availableStores[0]);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState({});
  const [orderULID, setOrderULID] = useState(generateULID());
  const [notes, setNotes] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [lastSavedOrder, setLastSavedOrder] = useState(null);
  const [isVisitCompleted, setIsVisitCompleted] = useState(!!linkedVisit?.checkout_at_client);

  useEffect(() => {
    setProducts(db.getProducts());
  }, []);

  useEffect(() => {
    if (selectedStore) {
      setStore(selectedStore);
    } else {
      const stores = db.getStores(staff?.id);
      if (stores.length > 0) {
        setStore(stores[0]);
      }
    }
  }, [selectedStore, staff?.id]);

  const handleUpdateQty = (productId, delta) => {
    setCart((prev) => {
      const current = prev[productId] || 0;
      const next = Math.max(0, current + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  };

  const calculateTotal = () => {
    let total = 0;
    for (const [productId, qty] of Object.entries(cart)) {
      const prod = products.find((p) => p.id === productId);
      if (prod) {
        total += prod.base_price * qty;
      }
    }
    return total;
  };

  const totalAmount = calculateTotal();
  const itemCount = Object.values(cart).reduce((a, b) => a + b, 0);

  const handleSaveOrderOffline = () => {
    if (itemCount === 0) return;

    const items = Object.entries(cart).map(([productId, qty]) => {
      const prod = products.find((p) => p.id === productId);
      return {
        product_id: productId,
        product_name: prod?.name || '',
        qty,
        price_at_order: prod?.base_price || 0,
        notes,
      };
    });

    const orderData = {
      id: orderULID,
      store_id: store.id,
      sales_rep_id: staff?.id || 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
      visit_id: linkedVisit?.id || null,
      total_amount: totalAmount,
      created_at_client: new Date().toISOString(),
    };

    const saved = db.createOrder(orderData, items);
    setLastSavedOrder(saved);
    setIsSuccess(true);

    if (syncManager.isOnline) {
      syncManager.triggerSync();
    }
  };

  const handleCheckoutVisitFromOrder = async () => {
    if (linkedVisit?.id) {
      await syncManager.checkoutVisitDirect(linkedVisit.id, new Date().toISOString());
      setIsVisitCompleted(true);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <ArrowLeft size={16} color="#0284c7" />
        <Text style={styles.backBtnText}>Back to Routes</Text>
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Order Entry (Offline-First)</Text>
        <Text style={styles.subtitle}>Orders are securely stored on device and queued for server sync</Text>
      </View>

      <View style={styles.metaCard}>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Ordering Store:</Text>
          <Text style={styles.metaValue}>{store?.name}</Text>
        </View>
        {availableStores.length > 1 && !linkedVisit && (
          <View style={styles.storeSelectorRow}>
            {availableStores.map((s) => (
              <TouchableOpacity
                key={s.id}
                style={[styles.storePill, store?.id === s.id && styles.storePillActive]}
                onPress={() => setStore(s)}
              >
                <Text style={[styles.storePillText, store?.id === s.id && styles.storePillTextActive]}>
                  {s.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Order Reference ID:</Text>
          <Text style={styles.ulidText}>{orderULID}</Text>
        </View>
        {linkedVisit && (
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Linked Visit:</Text>
            <Text style={styles.visitText}>{linkedVisit.id}</Text>
          </View>
        )}
        {linkedVisit && linkedVisit.checkout_at_client && (
          <View style={styles.repeatOrderNotice}>
            <CheckCircle2 size={13} color="#059669" />
            <Text style={styles.repeatOrderNoticeText}>
              Pesanan Tambahan (Kunjungan toko hari ini sudah selesai)
            </Text>
          </View>
        )}
      </View>

      <Text style={styles.sectionTitle}>Product Catalog (Stored Locally)</Text>

      <View style={styles.productList}>
        {products.map((prod) => {
          const qty = cart[prod.id] || 0;
          return (
            <View key={prod.id} style={styles.productCard}>
              <View style={styles.productInfo}>
                <Text style={styles.productName}>{prod.name}</Text>
                <Text style={styles.productSku}>{prod.sku} • {prod.category}</Text>
                <Text style={styles.productPrice}>{formatCurrency(prod.base_price)}</Text>
              </View>

              <View style={styles.stepper}>
                <TouchableOpacity
                  style={[styles.stepperBtn, qty === 0 && styles.stepperBtnDisabled]}
                  onPress={() => handleUpdateQty(prod.id, -1)}
                  disabled={qty === 0}
                >
                  <Minus size={14} color={qty === 0 ? '#94a3b8' : '#ffffff'} />
                </TouchableOpacity>
                <Text style={styles.stepperQty}>{formatNumber(qty)}</Text>
                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => handleUpdateQty(prod.id, 1)}
                >
                  <Plus size={14} color="#ffffff" />
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total Quantity:</Text>
          <Text style={styles.summaryVal}>{formatNumber(itemCount)} units</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryTotalLabel}>Total Order Amount:</Text>
          <Text style={styles.summaryTotalVal}>{formatCurrency(totalAmount)}</Text>
        </View>

        {isSuccess ? (
          <View style={styles.successContainer}>
            <View style={styles.successBanner}>
              <Check size={20} color="#059669" />
              <Text style={styles.successText}>Order Saved Offline Successfully!</Text>
            </View>
            <View style={styles.postOrderActions}>
              {linkedVisit && !isVisitCompleted && (
                <TouchableOpacity
                  style={styles.checkoutVisitBtn}
                  onPress={handleCheckoutVisitFromOrder}
                >
                  <CheckCircle2 size={16} color="#ffffff" />
                  <Text style={styles.checkoutVisitBtnText}>Selesaikan Kunjungan Toko Ini</Text>
                </TouchableOpacity>
              )}
              {isVisitCompleted && (
                <View style={styles.visitCompletedBanner}>
                  <CheckCircle2 size={15} color="#059669" />
                  <Text style={styles.visitCompletedText}>Kunjungan toko telah ditandai Selesai</Text>
                </View>
              )}
              <TouchableOpacity
                style={styles.collectNowBtn}
                onPress={() => onNavigateToPayment?.(store, lastSavedOrder || { id: orderULID, total_amount: totalAmount })}
              >
                <Banknote size={16} color="#ffffff" />
                <Text style={styles.collectNowBtnText}>Collect Payment Now</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.finishBtn}
                onPress={() => onComplete?.()}
              >
                <Text style={styles.finishBtnText}>Finish & View Sync Queue</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.submitBtn, itemCount === 0 && styles.submitBtnDisabled]}
            disabled={itemCount === 0}
            onPress={handleSaveOrderOffline}
          >
            <ShoppingBag size={18} color="#ffffff" />
            <Text style={styles.submitBtnText}>Save Order to Sync Queue</Text>
          </TouchableOpacity>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 32,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
    backgroundColor: '#ffffff',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  backBtnText: {
    color: '#0284c7',
    fontSize: 13,
    fontWeight: '600',
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
  },
  metaCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 18,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaLabel: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  ulidText: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: '#0284c7',
    fontWeight: '700',
    backgroundColor: '#eff6ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  visitText: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: '#059669',
    fontWeight: '700',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 12,
  },
  productList: {
    gap: 10,
    marginBottom: 20,
  },
  productCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  productSku: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: '#059669',
    marginTop: 4,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    padding: 4,
    gap: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  stepperBtn: {
    backgroundColor: '#0284c7',
    width: 28,
    height: 28,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperBtnDisabled: {
    backgroundColor: '#e2e8f0',
  },
  stepperQty: {
    color: '#0f172a',
    fontWeight: '700',
    fontSize: 14,
    minWidth: 20,
    textAlign: 'center',
  },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 40,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    color: '#64748b',
    fontSize: 13,
  },
  summaryVal: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '700',
  },
  summaryTotalLabel: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '700',
  },
  summaryTotalVal: {
    color: '#059669',
    fontSize: 18,
    fontWeight: '800',
  },
  submitBtn: {
    backgroundColor: '#0284c7',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
    marginTop: 6,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  submitBtnDisabled: {
    backgroundColor: '#e2e8f0',
    shadowOpacity: 0,
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    padding: 13,
    borderRadius: 10,
  },
  successText: {
    color: '#059669',
    fontWeight: '700',
    fontSize: 14,
  },
  successContainer: {
    gap: 12,
  },
  postOrderActions: {
    gap: 8,
  },
  collectNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingVertical: 12,
    borderRadius: 8,
  },
  collectNowBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  finishBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f1f5f9',
    paddingVertical: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  finishBtnText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '600',
  },
  storeSelectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
    marginBottom: 6,
  },
  storePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  storePillActive: {
    backgroundColor: '#eff6ff',
    borderColor: '#0284c7',
  },
  storePillText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  storePillTextActive: {
    color: '#0284c7',
    fontWeight: '700',
  },
  checkoutVisitBtn: {
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 8,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  checkoutVisitBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  visitCompletedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingVertical: 8,
    borderRadius: 8,
  },
  visitCompletedText: {
    color: '#059669',
    fontSize: 12,
    fontWeight: '700',
  },
  repeatOrderNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    marginTop: 4,
  },
  repeatOrderNoticeText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '600',
  },
});
