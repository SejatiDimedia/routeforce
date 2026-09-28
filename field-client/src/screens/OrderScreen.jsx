import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput } from 'react-native';
import { ShoppingBag, Plus, Minus, Check, ArrowLeft, Banknote, CheckCircle2, Search, PackageOpen, FileText } from 'lucide-react';
import { generateULID } from '../lib/ulid.js';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';
import { formatCurrency, formatNumber } from '../lib/formatters.js';

export default function OrderScreen({ selectedStore, linkedVisit, staff, onBack, onComplete, onNavigateToPayment }) {
  const availableStores = db.getStores(staff?.id);
  const [store, setStore] = useState(selectedStore || availableStores[0]);
  const [products, setProducts] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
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

  const filteredProducts = products.filter((p) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.sku && p.sku.toLowerCase().includes(q)) ||
      (p.category && p.category.toLowerCase().includes(q))
    );
  });

  const handleSaveOrderOffline = () => {
    if (itemCount === 0 || !store) return;

    const items = Object.entries(cart).map(([productId, qty]) => {
      const prod = products.find((p) => p.id === productId);
      return {
        product_id: productId,
        product_name: prod?.name || '',
        qty,
        price_at_order: prod?.base_price || 0,
        notes: notes.trim() || undefined,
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
        <Text style={styles.backBtnText}>Kembali ke Rute</Text>
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Buat Pesanan Toko</Text>
        <Text style={styles.subtitle}>
          Pesanan tersimpan offline di perangkat dan otomatis disinkronkan ke server saat online
        </Text>
      </View>

      <View style={styles.metaCard}>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Toko Pemesan:</Text>
          <Text style={styles.metaValue}>{store?.name || 'Toko Belum Dipilih'}</Text>
        </View>

        {availableStores.length > 1 && !linkedVisit && (
          <View style={{ marginTop: 6 }}>
            <Text style={styles.selectorLabel}>Ganti Toko:</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.storeSelectorScroll}
            >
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
            </ScrollView>
          </View>
        )}

        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>ID Referensi Pesanan:</Text>
          <Text style={styles.ulidText}>{orderULID}</Text>
        </View>

        {linkedVisit && (
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>ID Kunjungan Terhubung:</Text>
            <Text style={styles.visitText}>{linkedVisit.id}</Text>
          </View>
        )}

        {linkedVisit && linkedVisit.checkout_at_client && (
          <View style={styles.repeatOrderNotice}>
            <CheckCircle2 size={14} color="#059669" />
            <Text style={styles.repeatOrderNoticeText}>
              Pesanan Tambahan (Kunjungan toko hari ini sudah berstatus Selesai)
            </Text>
          </View>
        )}
      </View>

      {/* Product Search & Header */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Katalog Produk ({filteredProducts.length})</Text>
      </View>

      <View style={styles.searchBox}>
        <Search size={16} color="#64748b" />
        <TextInput
          style={styles.searchInput}
          placeholder="Cari nama produk, SKU, atau kategori..."
          placeholderTextColor="#64748b"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery ? (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Text style={styles.clearSearchText}>Batal</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Product List or Empty State */}
      {products.length === 0 ? (
        <View style={styles.stateContainer}>
          <PackageOpen size={36} color="#64748b" />
          <Text style={styles.stateTitle}>Katalog Produk Kosong</Text>
          <Text style={styles.stateSubtitle}>
            Belum ada master produk tersimpan di perangkat offline. Silakan buka menu Sinkronisasi.
          </Text>
        </View>
      ) : filteredProducts.length === 0 ? (
        <View style={styles.stateContainer}>
          <Search size={32} color="#64748b" />
          <Text style={styles.stateTitle}>Produk Tidak Ditemukan</Text>
          <Text style={styles.stateSubtitle}>
            Tidak ada produk yang cocok dengan kata kunci "{searchQuery}".
          </Text>
        </View>
      ) : (
        <View style={styles.productList}>
          {filteredProducts.map((prod) => {
            const qty = cart[prod.id] || 0;
            return (
              <View key={prod.id} style={styles.productCard}>
                <View style={styles.productInfo}>
                  <Text style={styles.productName}>{prod.name}</Text>
                  <Text style={styles.productSku}>{prod.sku} • {prod.category}</Text>
                  <Text style={styles.productPrice}>{formatCurrency(prod.base_price)}</Text>
                </View>

                {/* Stepper with >= 44px touch targets */}
                <View style={styles.stepper}>
                  <TouchableOpacity
                    style={[styles.stepperBtn, qty === 0 && styles.stepperBtnDisabled]}
                    onPress={() => handleUpdateQty(prod.id, -1)}
                    disabled={qty === 0}
                    accessibilityLabel={`Kurangi ${prod.name}`}
                  >
                    <Minus size={18} color={qty === 0 ? '#94a3b8' : '#ffffff'} />
                  </TouchableOpacity>

                  <Text style={styles.stepperQty}>{formatNumber(qty)}</Text>

                  <TouchableOpacity
                    style={styles.stepperBtn}
                    onPress={() => handleUpdateQty(prod.id, 1)}
                    accessibilityLabel={`Tambah ${prod.name}`}
                  >
                    <Plus size={18} color="#ffffff" />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* Order Summary & Notes */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total Kuantitas:</Text>
          <Text style={styles.summaryVal}>{formatNumber(itemCount)} unit</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryTotalLabel}>Total Nilai Pesanan:</Text>
          <Text style={styles.summaryTotalVal}>{formatCurrency(totalAmount)}</Text>
        </View>

        {!isSuccess && (
          <View style={styles.notesGroup}>
            <View style={styles.notesHeader}>
              <FileText size={14} color="#64748b" />
              <Text style={styles.notesLabel}>Catatan Pesanan (Opsional):</Text>
            </View>
            <TextInput
              style={styles.notesInput}
              placeholder="Contoh: Kirim pagi hari, titip kasir depan..."
              placeholderTextColor="#64748b"
              value={notes}
              onChangeText={setNotes}
              multiline
            />
          </View>
        )}

        {isSuccess ? (
          <View style={styles.successContainer}>
            <View style={styles.successBanner}>
              <Check size={20} color="#059669" />
              <Text style={styles.successText}>Pesanan Berhasil Disimpan Offline!</Text>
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
                <Text style={styles.collectNowBtnText}>Tagih Pembayaran Sekarang</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.finishBtn}
                onPress={() => onComplete?.()}
              >
                <Text style={styles.finishBtnText}>Selesai & Lihat Antrean Sinkron</Text>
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
            <Text style={styles.submitBtnText}>Simpan Pesanan ke Antrean</Text>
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
    paddingBottom: 36,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
    backgroundColor: '#ffffff',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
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
    lineHeight: 18,
  },
  metaCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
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
  selectorLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    marginBottom: 4,
  },
  storeSelectorScroll: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  storePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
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
  repeatOrderNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    marginTop: 4,
  },
  repeatOrderNoticeText: {
    fontSize: 11,
    color: '#065f46',
    fontWeight: '600',
    flex: 1,
  },
  sectionHeaderRow: {
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0f172a',
    padding: 0,
  },
  clearSearchText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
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
    paddingRight: 12,
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  productSku: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 2,
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: '#059669',
    marginTop: 4,
  },

  // Stepper with >= 44px tap targets
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 4,
    gap: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  stepperBtn: {
    backgroundColor: '#0284c7',
    width: 44,
    height: 44,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperBtnDisabled: {
    backgroundColor: '#cbd5e1',
  },
  stepperQty: {
    color: '#0f172a',
    fontWeight: '800',
    fontSize: 16,
    minWidth: 28,
    textAlign: 'center',
  },

  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 40,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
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
  notesGroup: {
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 10,
  },
  notesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  notesLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  notesInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    padding: 10,
    fontSize: 13,
    color: '#0f172a',
    minHeight: 52,
  },
  submitBtn: {
    backgroundColor: '#0284c7',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 10,
    marginTop: 6,
  },
  submitBtnDisabled: {
    backgroundColor: '#cbd5e1',
  },
  submitBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 15,
  },
  successContainer: {
    gap: 12,
    marginTop: 6,
  },
  successBanner: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 8,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  successText: {
    color: '#059669',
    fontWeight: '700',
    fontSize: 13,
    flex: 1,
  },
  postOrderActions: {
    gap: 8,
  },
  checkoutVisitBtn: {
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 8,
  },
  checkoutVisitBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  visitCompletedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ecfdf5',
    padding: 8,
    borderRadius: 6,
  },
  visitCompletedText: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '600',
  },
  collectNowBtn: {
    backgroundColor: '#0284c7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 8,
  },
  collectNowBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  finishBtn: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 8,
  },
  finishBtnText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '600',
  },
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
  stateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 10,
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
    maxWidth: 280,
  },
});
