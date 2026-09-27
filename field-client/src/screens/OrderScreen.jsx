import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { ShoppingBag, Plus, Minus, Check, ArrowLeft, Banknote } from 'lucide-react';
import { generateULID } from '../lib/ulid.js';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';
import PaymentCollectionModal from './PaymentCollectionModal.jsx';

export default function OrderScreen({ selectedStore, linkedVisit, staff, onBack, onComplete }) {
  const [store, setStore] = useState(selectedStore || db.getStores()[0]);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState({});
  const [orderULID, setOrderULID] = useState(generateULID());
  const [notes, setNotes] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [lastSavedOrder, setLastSavedOrder] = useState(null);

  useEffect(() => {
    setProducts(db.getProducts());
  }, []);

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

  return (
    <ScrollView style={styles.container}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <ArrowLeft size={16} color="#0284c7" />
        <Text style={styles.backBtnText}>Kembali ke Rute</Text>
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Entri Order (Offline-First)</Text>
        <Text style={styles.subtitle}>Order tersimpan aman di perangkat dan siap disinkronkan ke server</Text>
      </View>

      <View style={styles.metaCard}>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Toko Pemesan:</Text>
          <Text style={styles.metaValue}>{store?.name}</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>ID Referensi Pesanan:</Text>
          <Text style={styles.ulidText}>{orderULID}</Text>
        </View>
        {linkedVisit && (
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Terkait Kunjungan:</Text>
            <Text style={styles.visitText}>{linkedVisit.id}</Text>
          </View>
        )}
      </View>

      <Text style={styles.sectionTitle}>Katalog Produk (Tersimpan Lokal)</Text>

      <View style={styles.productList}>
        {products.map((prod) => {
          const qty = cart[prod.id] || 0;
          return (
            <View key={prod.id} style={styles.productCard}>
              <View style={styles.productInfo}>
                <Text style={styles.productName}>{prod.name}</Text>
                <Text style={styles.productSku}>{prod.sku} • {prod.category}</Text>
                <Text style={styles.productPrice}>Rp {Number(prod.base_price).toLocaleString('id-ID')}</Text>
              </View>

              <View style={styles.stepper}>
                <TouchableOpacity
                  style={[styles.stepperBtn, qty === 0 && styles.stepperBtnDisabled]}
                  onPress={() => handleUpdateQty(prod.id, -1)}
                  disabled={qty === 0}
                >
                  <Minus size={14} color={qty === 0 ? '#94a3b8' : '#ffffff'} />
                </TouchableOpacity>
                <Text style={styles.stepperQty}>{qty}</Text>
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
          <Text style={styles.summaryLabel}>Total Kuantitas:</Text>
          <Text style={styles.summaryVal}>{itemCount} unit</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryTotalLabel}>Total Nilai Pesanan:</Text>
          <Text style={styles.summaryTotalVal}>Rp {Number(totalAmount).toLocaleString('id-ID')}</Text>
        </View>

        {isSuccess ? (
          <View style={styles.successContainer}>
            <View style={styles.successBanner}>
              <Check size={20} color="#059669" />
              <Text style={styles.successText}>Order Berhasil Disimpan Offline!</Text>
            </View>
            <View style={styles.postOrderActions}>
              <TouchableOpacity
                style={styles.collectNowBtn}
                onPress={() => setShowPaymentModal(true)}
              >
                <Banknote size={16} color="#ffffff" />
                <Text style={styles.collectNowBtnText}>Terima Pembayaran Langsung</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.finishBtn}
                onPress={() => onComplete?.()}
              >
                <Text style={styles.finishBtnText}>Selesai & Ke Antrean Sync</Text>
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
            <Text style={styles.submitBtnText}>Simpan Order ke Antrean Sync</Text>
          </TouchableOpacity>
        )}
      </View>

      <PaymentCollectionModal
        visible={showPaymentModal}
        store={store}
        order={lastSavedOrder || { id: orderULID, total_amount: totalAmount }}
        staff={staff}
        onClose={() => setShowPaymentModal(false)}
        onPaymentSuccess={() => {
          setShowPaymentModal(false);
          onComplete?.();
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#f8fafc',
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
});
