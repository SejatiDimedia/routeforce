import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { ShoppingBag, Plus, Minus, Check, ArrowLeft, Smartphone, AlertCircle } from 'lucide-react';
import { generateULID } from '../lib/ulid.js';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';

export default function OrderScreen({ selectedStore, linkedVisit, onBack, onComplete }) {
  const [store, setStore] = useState(selectedStore || db.getStores()[0]);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState({});
  const [orderULID, setOrderULID] = useState(generateULID());
  const [notes, setNotes] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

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
      sales_rep_id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
      visit_id: linkedVisit?.id || null,
      total_amount: totalAmount,
      created_at_client: new Date().toISOString(),
    };

    db.createOrder(orderData, items);
    setIsSuccess(true);

    if (syncManager.isOnline) {
      syncManager.triggerSync();
    }

    setTimeout(() => {
      onComplete?.();
    }, 1200);
  };

  return (
    <ScrollView style={styles.container}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <ArrowLeft size={16} color="#94a3b8" />
        <Text style={styles.backBtnText}>Kembali</Text>
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Entri Order (Offline)</Text>
        <Text style={styles.subtitle}>Order tersimpan di SQLite lokal perangkat dan terbit dengan ULID unik</Text>
      </View>

      <View style={styles.metaCard}>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Toko:</Text>
          <Text style={styles.metaValue}>{store?.name}</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Order ULID:</Text>
          <Text style={styles.ulidText}>{orderULID}</Text>
        </View>
        {linkedVisit && (
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Linked Visit:</Text>
            <Text style={styles.visitText}>{linkedVisit.id}</Text>
          </View>
        )}
      </View>

      <Text style={styles.sectionTitle}>Katalog Produk (Local Cache)</Text>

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
                  <Minus size={14} color={qty === 0 ? '#475569' : '#f8fafc'} />
                </TouchableOpacity>
                <Text style={styles.stepperQty}>{qty}</Text>
                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => handleUpdateQty(prod.id, 1)}
                >
                  <Plus size={14} color="#f8fafc" />
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total Item:</Text>
          <Text style={styles.summaryVal}>{itemCount} unit</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryTotalLabel}>Total Harga:</Text>
          <Text style={styles.summaryTotalVal}>Rp {Number(totalAmount).toLocaleString('id-ID')}</Text>
        </View>

        {isSuccess ? (
          <View style={styles.successBanner}>
            <Check size={20} color="#10b981" />
            <Text style={styles.successText}>Order Berhasil Disimpan Offline!</Text>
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  backBtnText: {
    color: '#94a3b8',
    fontSize: 14,
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#f8fafc',
  },
  subtitle: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 2,
  },
  metaCard: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 18,
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaLabel: {
    fontSize: 12,
    color: '#64748b',
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#f1f5f9',
  },
  ulidText: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: '#38bdf8',
    fontWeight: '600',
  },
  visitText: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: '#10b981',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#cbd5e1',
    marginBottom: 10,
  },
  productList: {
    gap: 10,
    marginBottom: 20,
  },
  productCard: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#f8fafc',
  },
  productSku: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  productPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: '#38bdf8',
    marginTop: 4,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    borderRadius: 8,
    padding: 4,
    gap: 10,
  },
  stepperBtn: {
    backgroundColor: '#334155',
    width: 28,
    height: 28,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperBtnDisabled: {
    opacity: 0.4,
  },
  stepperQty: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 14,
    minWidth: 18,
    textAlign: 'center',
  },
  summaryCard: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 40,
    gap: 10,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    color: '#94a3b8',
    fontSize: 13,
  },
  summaryVal: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '600',
  },
  summaryTotalLabel: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '700',
  },
  summaryTotalVal: {
    color: '#10b981',
    fontSize: 17,
    fontWeight: '800',
  },
  submitBtn: {
    backgroundColor: '#2563eb',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
    marginTop: 6,
  },
  submitBtnDisabled: {
    backgroundColor: '#334155',
    opacity: 0.5,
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
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: '#10b981',
    padding: 12,
    borderRadius: 10,
  },
  successText: {
    color: '#10b981',
    fontWeight: '700',
    fontSize: 14,
  },
});
