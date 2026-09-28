import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, ActivityIndicator } from 'react-native';
import {
  ArrowLeft,
  CreditCard,
  Banknote,
  QrCode,
  FileText,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Building,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { generateULID } from '../lib/ulid.js';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';
import { formatCurrency, formatNumber, parseFormattedNumber } from '../lib/formatters.js';

export default function PaymentScreen({
  selectedStore,
  selectedOrder,
  staff,
  onBack,
  onComplete,
}) {
  const availableStores = db.getStores(staff?.id);
  const [store, setStore] = useState(selectedStore || availableStores[0]);
  const [storeOrders, setStoreOrders] = useState([]);
  const [billableOrders, setBillableOrders] = useState([]);
  const [paidOrders, setPaidOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(selectedOrder?.id || '');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash'); // 'cash' | 'qris' | 'bank_transfer' | 'giro'
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [showPaidList, setShowPaidList] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successResult, setSuccessResult] = useState(null);

  // Load and synchronize orders for the current store
  const refreshOrders = useCallback(async (currentStore) => {
    let allOrders = db.getOrders();

    // If online, fetch latest orders from server to synchronize payment statuses
    const token = localStorage.getItem('rf_field_token');
    if (token && syncManager.isOnline) {
      try {
        const resp = await fetch('/api/v1/orders', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resp.ok) {
          const serverOrders = await resp.json();
          if (Array.isArray(serverOrders)) {
            allOrders = db.syncOrders(serverOrders);
          }
        }
      } catch (e) {
        console.warn('Could not refresh orders from server:', e);
      }
    }

    const filtered = currentStore ? allOrders.filter((o) => o.store_id === currentStore.id) : allOrders;
    setStoreOrders(filtered);

    // Filter: Only UNPAID or PARTIALLY PAID orders appear in billable list!
    const billable = filtered.filter((o) => o.payment_status !== 'paid' && o.status !== 'cancelled');
    const paid = filtered.filter((o) => o.payment_status === 'paid');

    setBillableOrders(billable);
    setPaidOrders(paid);

    // Initial order selection logic
    if (selectedOrder) {
      // If the passed order is already paid, notify and don't select for payment
      const freshOrder = filtered.find((o) => o.id === selectedOrder.id) || selectedOrder;
      if (freshOrder.payment_status === 'paid') {
        setSelectedOrderId('');
        setAmount('');
      } else {
        setSelectedOrderId(freshOrder.id);
        const remaining = freshOrder.remaining_amount != null ? freshOrder.remaining_amount : freshOrder.total_amount;
        setAmount(remaining ? formatNumber(remaining) : '');
      }
    } else if (billable.length > 0) {
      setSelectedOrderId(billable[0].id);
      const remaining = billable[0].remaining_amount != null ? billable[0].remaining_amount : billable[0].total_amount;
      setAmount(remaining ? formatNumber(remaining) : '');
    } else {
      setSelectedOrderId('');
      setAmount('');
    }
  }, [selectedOrder]);

  useEffect(() => {
    const currentStore = selectedStore || db.getStores(staff?.id)[0];
    setStore(currentStore);
    refreshOrders(currentStore);
  }, [selectedStore, staff?.id, refreshOrders]);

  const currentOrder = storeOrders.find((o) => o.id === selectedOrderId) || selectedOrder;
  const orderRemaining = currentOrder
    ? (currentOrder.remaining_amount != null ? Number(currentOrder.remaining_amount) : Number(currentOrder.total_amount || 0))
    : 0;

  const handleSelectOrder = (ordId) => {
    setSelectedOrderId(ordId);
    const found = storeOrders.find((o) => o.id === ordId);
    if (found) {
      const remaining = found.remaining_amount != null ? found.remaining_amount : found.total_amount;
      setAmount(remaining ? formatNumber(remaining) : '');
    }
  };

  const handleAmountChange = (text) => {
    const cleanDigits = text.replace(/[^0-9]/g, '');
    if (!cleanDigits) {
      setAmount('');
      return;
    }
    setAmount(formatNumber(cleanDigits));
  };

  const handleQuickAmount = (type) => {
    let rawVal = 0;
    if (type === 'full') {
      rawVal = orderRemaining || 100000;
    } else if (type === 'half') {
      rawVal = Math.round((orderRemaining || 100000) / 2);
    } else {
      rawVal = Number(type);
    }
    setAmount(formatNumber(rawVal));
  };

  const handleSubmit = async () => {
    if (!selectedOrderId.trim()) {
      setError('Select or enter an invoice Order ID to settle');
      return;
    }

    // Check if the order is already marked as paid
    const existingOrder = storeOrders.find((o) => o.id === selectedOrderId.trim());
    if (existingOrder && existingOrder.payment_status === 'paid') {
      setError(`Invoice ${selectedOrderId} is already PAID. No remaining balance.`);
      return;
    }

    const numAmount = parseFormattedNumber(amount);
    if (!numAmount || numAmount <= 0) {
      setError('Payment amount must be greater than Rp 0');
      return;
    }

    if (orderRemaining > 0 && numAmount > orderRemaining) {
      setError(`Payment amount (${formatCurrency(numAmount)}) exceeds remaining balance (${formatCurrency(orderRemaining)})`);
      return;
    }

    setLoading(true);
    setError('');

    // Unique transaction validation reference
    const clientTransactionRef = `pay-${selectedOrderId}-${generateULID()}`;

    // 1. If in offline mode, save locally immediately (Store-and-Forward)
    if (!syncManager.isOnline) {
      const localPayment = db.createPayment({
        id: generateULID(),
        order_id: selectedOrderId.trim(),
        store_id: store?.id || '',
        sales_rep_id: staff?.id || '',
        amount: numAmount,
        method,
        status: 'pending_sync',
        idempotency_key: clientTransactionRef,
        notes: notes.trim() || 'Offline field collection',
      });
      setSuccessResult({
        offline: true,
        amount: numAmount,
        method,
        clientTransactionRef,
        payment: localPayment,
        timestamp: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
      });
      refreshOrders(store);
      setLoading(false);
      return;
    }

    try {
      const token = localStorage.getItem('rf_field_token');
      const payload = {
        order_id: selectedOrderId.trim(),
        amount: numAmount,
        method,
        reference_no: referenceNo.trim() || undefined,
        notes: notes.trim() || undefined,
        idempotency_key: clientTransactionRef,
      };

      const res = await fetch('/api/v1/payments/collect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Idempotency-Key': clientTransactionRef,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to process payment collection');
      }

      // Record in offline database & update local order payment status
      db.createPayment({
        id: data.payment?.id || generateULID(),
        order_id: selectedOrderId.trim(),
        store_id: store?.id || '',
        sales_rep_id: staff?.id || '',
        amount: numAmount,
        method,
        status: 'success',
        idempotency_key: clientTransactionRef,
        is_duplicate: !!data.is_duplicate,
        order_payment_status: data.order_payment_status,
      });

      setSuccessResult({
        ...data,
        amount: numAmount,
        method,
        clientTransactionRef,
        timestamp: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
      });

      // Refresh orders immediately so the paid order is removed from billable list!
      refreshOrders(store);
    } catch (err) {
      console.warn('Online collection failed, fallback to local storage:', err);
      // Offline fallback
      if (!syncManager.isOnline || err.message.includes('fetch')) {
        const localPayment = db.createPayment({
          id: generateULID(),
          order_id: selectedOrderId.trim(),
          store_id: store?.id || '',
          sales_rep_id: staff?.id || '',
          amount: numAmount,
          method,
          status: 'pending_sync',
          idempotency_key: clientTransactionRef,
          notes: notes.trim() || 'Offline field collection',
        });
        setSuccessResult({
          offline: true,
          amount: numAmount,
          method,
          clientTransactionRef,
          payment: localPayment,
          timestamp: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
        });

        // Refresh orders immediately
        refreshOrders(store);
      } else {
        setError(err.message || 'System error occurred while processing payment');
      }
    } finally {
      setLoading(false);
    }
  };

  const getMethodBadge = (m) => {
    switch (m) {
      case 'cash':
        return { label: 'Cash', icon: Banknote };
      case 'qris':
        return { label: 'QRIS', icon: QrCode };
      case 'bank_transfer':
        return { label: 'Bank Transfer', icon: CreditCard };
      case 'giro':
        return { label: 'Giro Cheque', icon: FileText };
      default:
        return { label: m, icon: Banknote };
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Back button */}
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <ArrowLeft size={16} color="#0284c7" />
        <Text style={styles.backBtnText}>Kembali ke Rute</Text>
      </TouchableOpacity>

      {/* Screen Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Penerimaan Pembayaran</Text>
        <Text style={styles.subtitle}>
          Pencatatan pelunasan faktur pesanan toko dan penerimaan bukti pembayaran
        </Text>
      </View>

      {/* Store Information Card */}
      <View style={styles.storeCard}>
        <View style={styles.storeIconWrap}>
          <Building size={20} color="#0284c7" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.storeName}>{store?.name || 'Toko Mitra'}</Text>
          <Text style={styles.storeAddress}>{store?.address || 'Wilayah Bandung'}</Text>
        </View>
        <View style={styles.staffBadge}>
          <Text style={styles.staffBadgeText}>{staff?.name || 'Sales Rep'}</Text>
        </View>
      </View>

      {availableStores.length > 1 && !selectedOrder && (
        <View style={styles.storeSelectorWrap}>
          <Text style={styles.storeSelectorLabel}>Pilih Toko Lain:</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.storeSelectorScroll}
          >
            {availableStores.map((s) => (
              <TouchableOpacity
                key={s.id}
                style={[styles.storePill, store?.id === s.id && styles.storePillActive]}
                onPress={() => {
                  setStore(s);
                  refreshOrders(s);
                }}
              >
                <Text style={[styles.storePillText, store?.id === s.id && styles.storePillTextActive]}>
                  {s.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Success View / Digital Receipt */}
      {successResult ? (
        <View style={styles.successCard}>
          <View style={styles.successIconWrap}>
            <CheckCircle2 size={44} color="#059669" />
          </View>
          <Text style={styles.successTitle}>
            {successResult.is_duplicate ? 'Pembayaran Sudah Tercatat Sebelumnya' : 'Pembayaran Berhasil Dicatat!'}
          </Text>
          <Text style={styles.successSubtitle}>
            {successResult.offline
              ? 'Tersimpan aman di perangkat. Akan otomatis disinkronkan ke server saat terhubung internet.'
              : successResult.is_duplicate
              ? 'Transaksi dengan nomor referensi ini sudah pernah dicatat. Sistem mencegah pencatatan ganda.'
              : 'Status pembayaran faktur telah diperbarui secara resmi di server RouteForce.'}
          </Text>

          {/* Receipt Box */}
          <View style={styles.receiptBox}>
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>Jumlah Diterima</Text>
              <Text style={styles.receiptAmount}>
                {formatCurrency(successResult.amount)}
              </Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>Metode Pembayaran</Text>
              <Text style={styles.receiptValue}>
                {getMethodBadge(successResult.method).label}
              </Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>No. Faktur Pesanan</Text>
              <Text style={styles.receiptCode}>{selectedOrderId}</Text>
            </View>
            {successResult.order_payment_status && (
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Status Pelunasan</Text>
                <View
                  style={[
                    styles.statusPill,
                    successResult.order_payment_status === 'paid'
                      ? styles.statusPillPaid
                      : styles.statusPillPartial,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      successResult.order_payment_status === 'paid'
                        ? styles.statusPillTextPaid
                        : styles.statusPillTextPartial,
                    ]}
                  >
                    {successResult.order_payment_status === 'paid' ? 'LUNAS' : 'SEBAGIAN'}
                  </Text>
                </View>
              </View>
            )}
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>No. Referensi Transaksi</Text>
              <Text style={styles.receiptRefText}>{successResult.clientTransactionRef}</Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>Waktu Transaksi</Text>
              <Text style={styles.receiptDate}>{successResult.timestamp}</Text>
            </View>
          </View>

          <View style={styles.actionButtons}>
            <TouchableOpacity style={styles.primaryBtn} onPress={onBack}>
              <Text style={styles.primaryBtnText}>Kembali ke Rute</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => {
                setSuccessResult(null);
                setAmount('');
                setReferenceNo('');
                setNotes('');
                refreshOrders(store);
              }}
            >
              <Text style={styles.secondaryBtnText}>Catat Pembayaran Lain</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        /* Form View */
        <View style={styles.formContainer}>
          {error ? (
            <View style={styles.errorBox}>
              <AlertCircle size={18} color="#dc2626" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* Section 1: Order / Invoice Selection (Filtered to UNPAID ONLY) */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionLabel}>Pilih Tagihan / Faktur Toko</Text>
              {paidOrders.length > 0 && (
                <TouchableOpacity
                  onPress={() => setShowPaidList(!showPaidList)}
                  style={styles.togglePaidBtn}
                >
                  <Text style={styles.togglePaidText}>
                    {showPaidList ? 'Tutup Riwayat' : `Riwayat Lunas (${paidOrders.length})`}
                  </Text>
                  {showPaidList ? <ChevronUp size={13} color="#0284c7" /> : <ChevronDown size={13} color="#0284c7" />}
                </TouchableOpacity>
              )}
            </View>

            {billableOrders.length === 0 ? (
              <View style={styles.allPaidBanner}>
                <CheckCircle2 size={26} color="#059669" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.allPaidTitle}>Semua Tagihan Toko Lunas!</Text>
                  <Text style={styles.allPaidDesc}>
                    Tidak ada tagihan tertunda yang perlu ditagih untuk {store?.name}.
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.orderList}>
                {billableOrders.map((ord) => {
                  const isSelected = ord.id === selectedOrderId;
                  const isPartial = ord.payment_status === 'partial';
                  const remaining = ord.remaining_amount != null ? ord.remaining_amount : ord.total_amount;
                  return (
                    <TouchableOpacity
                      key={ord.id}
                      style={[styles.orderOption, isSelected && styles.orderOptionSelected]}
                      onPress={() => handleSelectOrder(ord.id)}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.orderOptionCode}>{ord.id}</Text>
                          {isPartial ? (
                            <View style={styles.badgePartial}>
                              <Text style={styles.badgePartialText}>Sebagian</Text>
                            </View>
                          ) : (
                            <View style={styles.badgeUnpaid}>
                              <Text style={styles.badgeUnpaidText}>Belum Lunas</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.orderOptionMeta}>
                          {isPartial
                            ? `Sisa: ${formatCurrency(remaining)} (Total: ${formatCurrency(ord.total_amount)})`
                            : `Total Tagihan: ${formatCurrency(ord.total_amount)}`}
                        </Text>
                      </View>
                      {isSelected ? (
                        <View style={styles.checkCircleActive}>
                          <Check size={14} color="#ffffff" />
                        </View>
                      ) : (
                        <View style={styles.checkCircleInactive} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Collapsible Paid Orders List for History/Verification */}
            {showPaidList && paidOrders.length > 0 && (
              <View style={styles.paidHistoryWrap}>
                <Text style={styles.paidHistoryHeader}>Faktur Lunas ({paidOrders.length}):</Text>
                <View style={styles.orderList}>
                  {paidOrders.map((ord) => (
                    <View key={ord.id} style={styles.orderOptionPaid}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.orderOptionCodeMuted}>{ord.id}</Text>
                          <View style={styles.badgePaid}>
                            <Text style={styles.badgePaidText}>✓ Lunas</Text>
                          </View>
                        </View>
                        <Text style={styles.orderOptionMetaMuted}>
                          Total Dibayar: {formatCurrency(ord.total_amount)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}

            <View style={{ marginTop: 10 }}>
              <Text style={styles.inputSubLabel}>Atau Masukkan ID Faktur Manual:</Text>
              <TextInput
                style={styles.input}
                placeholder="Contoh: ord-202609-001"
                value={selectedOrderId}
                onChangeText={(text) => {
                  setSelectedOrderId(text);
                  const found = storeOrders.find((o) => o.id === text.trim());
                  if (found) {
                    const remaining = found.remaining_amount != null ? found.remaining_amount : found.total_amount;
                    setAmount(remaining ? formatNumber(remaining) : '');
                  }
                }}
                placeholderTextColor="#64748b"
              />
            </View>
          </View>

          {/* Section 2: Payment Amount */}
          <View style={styles.section}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={styles.sectionLabel}>Nominal Pembayaran Diterima (Rp)</Text>
              {orderRemaining > 0 && (
                <Text style={styles.remainingHint}>
                  Sisa: {formatCurrency(orderRemaining)}
                </Text>
              )}
            </View>
            <TextInput
              style={[styles.input, styles.amountInput]}
              keyboardType="numeric"
              placeholder="0"
              value={amount}
              onChangeText={handleAmountChange}
              placeholderTextColor="#64748b"
            />
            {amount && parseFormattedNumber(amount) > 0 ? (
              <View style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={{ fontSize: 12, color: '#0284c7', fontWeight: '700' }}>
                  Nominal: {formatCurrency(parseFormattedNumber(amount))}
                </Text>
              </View>
            ) : null}

            {/* Quick shortcuts based on remaining balance */}
            <View style={styles.quickAmounts}>
              <TouchableOpacity
                style={styles.quickPill}
                onPress={() => handleQuickAmount('full')}
              >
                <Text style={styles.quickPillText}>Bayar Lunas</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quickPill}
                onPress={() => handleQuickAmount('half')}
              >
                <Text style={styles.quickPillText}>50%</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quickPill}
                onPress={() => handleQuickAmount(50000)}
              >
                <Text style={styles.quickPillText}>Rp 50.000</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quickPill}
                onPress={() => handleQuickAmount(100000)}
              >
                <Text style={styles.quickPillText}>Rp 100.000</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Section 3: Payment Method */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Metode Pembayaran</Text>
            <View style={styles.methodGrid}>
              {[
                { key: 'cash', label: 'Tunai', icon: Banknote },
                { key: 'qris', label: 'QRIS', icon: QrCode },
                { key: 'bank_transfer', label: 'Transfer Bank', icon: CreditCard },
                { key: 'giro', label: 'Bilyet Giro', icon: FileText },
              ].map((m) => {
                const isSelected = method === m.key;
                const Icon = m.icon;
                return (
                  <TouchableOpacity
                    key={m.key}
                    style={[styles.methodCard, isSelected && styles.methodCardActive]}
                    onPress={() => setMethod(m.key)}
                  >
                    <Icon size={18} color={isSelected ? '#0284c7' : '#64748b'} />
                    <Text style={[styles.methodLabel, isSelected && styles.methodLabelActive]}>
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Section 4: Reference Number */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>No. Referensi Pembayaran (Opsional, misal no. transfer / cek):</Text>
            <TextInput
              style={styles.input}
              placeholder="Contoh: Bukti transfer BCA #8921 atau No. Giro #GR-77"
              value={referenceNo}
              onChangeText={setReferenceNo}
              placeholderTextColor="#64748b"
            />
          </View>

          {/* Section 5: Notes */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Catatan Pembayaran (Opsional):</Text>
            <TextInput
              style={[styles.input, { height: 60 }]}
              placeholder="Keterangan tambahan penerimaan pembayaran..."
              value={notes}
              onChangeText={setNotes}
              multiline
              placeholderTextColor="#64748b"
            />
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.submitBtn, (loading || (!selectedOrderId.trim() && billableOrders.length === 0)) && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={loading || (!selectedOrderId.trim() && billableOrders.length === 0)}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <>
                <CheckCircle2 size={18} color="#ffffff" />
                <Text style={styles.submitBtnText}>Konfirmasi Penerimaan Pembayaran</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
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
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12.5,
    color: '#64748b',
    marginTop: 2,
    lineHeight: 18,
  },
  storeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  storeIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  storeAddress: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 2,
  },
  staffBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  staffBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  formContainer: {
    paddingBottom: 40,
  },
  section: {
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  remainingHint: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0284c7',
  },
  togglePaidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  togglePaidText: {
    fontSize: 11,
    color: '#0284c7',
    fontWeight: '600',
  },
  inputSubLabel: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 4,
  },
  allPaidBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    padding: 14,
    borderRadius: 10,
  },
  allPaidTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#065f46',
  },
  allPaidDesc: {
    fontSize: 11.5,
    color: '#047857',
    marginTop: 2,
    lineHeight: 16,
  },
  orderList: {
    gap: 8,
  },
  orderOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  orderOptionSelected: {
    borderColor: '#0284c7',
    backgroundColor: '#f0f9ff',
  },
  orderOptionPaid: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    opacity: 0.75,
  },
  orderOptionCode: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  orderOptionCodeMuted: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748b',
  },
  orderOptionMeta: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 3,
  },
  orderOptionMetaMuted: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  badgePartial: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  badgePartialText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#0284c7',
  },
  badgeUnpaid: {
    backgroundColor: '#fff1f2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#fecdd3',
  },
  badgeUnpaidText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#e11d48',
  },
  badgePaid: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  badgePaidText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#059669',
  },
  paidHistoryWrap: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  paidHistoryHeader: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748b',
    marginBottom: 6,
  },
  checkCircleActive: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleInactive: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
  },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    color: '#0f172a',
  },
  amountInput: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  quickAmounts: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
    flexWrap: 'wrap',
  },
  quickPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  quickPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },
  methodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  methodCard: {
    flex: 1,
    minWidth: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  methodCardActive: {
    borderColor: '#0284c7',
    backgroundColor: '#f0f9ff',
  },
  methodLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  methodLabelActive: {
    color: '#0284c7',
    fontWeight: '700',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0284c7',
    paddingVertical: 13,
    borderRadius: 10,
    marginTop: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  submitBtnDisabled: {
    backgroundColor: '#cbd5e1',
    opacity: 0.7,
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 12,
    color: '#dc2626',
    flex: 1,
  },
  successCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    marginBottom: 40,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  successIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  successTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  successSubtitle: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  receiptBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    marginVertical: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 9,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receiptLabel: {
    fontSize: 11.5,
    color: '#64748b',
  },
  receiptAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: '#059669',
  },
  receiptValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0f172a',
  },
  receiptCode: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284c7',
  },
  receiptRefText: {
    fontSize: 10.5,
    color: '#64748b',
    fontFamily: 'monospace',
    maxWidth: '55%',
  },
  receiptDate: {
    fontSize: 11.5,
    color: '#0f172a',
    fontWeight: '600',
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 9999,
  },
  statusPillPaid: {
    backgroundColor: '#ecfdf5',
  },
  statusPillPartial: {
    backgroundColor: '#eff6ff',
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  statusPillTextPaid: {
    color: '#059669',
  },
  statusPillTextPartial: {
    color: '#0284c7',
  },
  actionButtons: {
    width: '100%',
    gap: 8,
  },
  primaryBtn: {
    backgroundColor: '#0284c7',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    backgroundColor: '#f1f5f9',
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  secondaryBtnText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '600',
  },
  storeSelectorWrap: {
    marginBottom: 14,
    paddingHorizontal: 2,
  },
  storeSelectorLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748b',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  storeSelectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  storeSelectorScroll: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  storePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#ffffff',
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
});
