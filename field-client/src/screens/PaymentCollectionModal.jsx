import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, Modal, ActivityIndicator } from 'react-native';
import {
  X,
  CreditCard,
  Banknote,
  QrCode,
  FileText,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Building,
  RefreshCw,
} from 'lucide-react';
import { generateULID } from '../lib/ulid.js';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';

export default function PaymentCollectionModal({
  visible,
  store,
  order,
  staff,
  onClose,
  onPaymentSuccess,
}) {
  const [selectedOrderId, setSelectedOrderId] = useState(order?.id || '');
  const [availableOrders, setAvailableOrders] = useState([]);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash'); // 'cash' | 'qris' | 'bank_transfer' | 'giro'
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successResult, setSuccessResult] = useState(null);

  useEffect(() => {
    if (visible) {
      setError('');
      setSuccessResult(null);
      // Load recent orders for store
      const localOrders = db.getOrders();
      const storeOrders = store ? localOrders.filter((o) => o.store_id === store.id) : localOrders;
      setAvailableOrders(storeOrders);

      if (order) {
        setSelectedOrderId(order.id);
        setAmount(String(order.total_amount || ''));
      } else if (storeOrders.length > 0) {
        setSelectedOrderId(storeOrders[0].id);
        setAmount(String(storeOrders[0].total_amount || ''));
      } else {
        setSelectedOrderId('');
        setAmount('');
      }
    }
  }, [visible, store, order]);

  if (!visible) return null;

  const currentOrder = availableOrders.find((o) => o.id === selectedOrderId) || order;
  const orderTotal = currentOrder ? Number(currentOrder.total_amount || 0) : 0;

  const handleSelectOrder = (ordId) => {
    setSelectedOrderId(ordId);
    const found = availableOrders.find((o) => o.id === ordId);
    if (found) {
      setAmount(String(found.total_amount || ''));
    }
  };

  const handleQuickAmount = (type) => {
    if (type === 'full') {
      setAmount(String(orderTotal || 100000));
    } else if (type === 'half') {
      setAmount(String(Math.round((orderTotal || 100000) / 2)));
    } else {
      setAmount(String(type));
    }
  };

  const handleSubmit = async () => {
    if (!selectedOrderId.trim()) {
      setError('Pilih atau masukkan ID Order tagihan');
      return;
    }
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      setError('Nominal pembayaran harus lebih besar dari 0');
      return;
    }

    setLoading(true);
    setError('');

    const idempotencyKey = `pay-${selectedOrderId}-${generateULID()}`;

    try {
      const token = localStorage.getItem('rf_field_token');
      const payload = {
        order_id: selectedOrderId.trim(),
        amount: numAmount,
        method,
        reference_no: referenceNo.trim() || undefined,
        notes: notes.trim() || undefined,
        idempotency_key: idempotencyKey,
      };

      const res = await fetch('/api/v1/payments/collect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memproses pembayaran ke server');
      }

      // Record locally in offline DB
      db.createPayment({
        id: data.payment?.id || generateULID(),
        order_id: selectedOrderId.trim(),
        store_id: store?.id || '',
        sales_rep_id: staff?.id || '',
        amount: numAmount,
        method,
        status: 'success',
        idempotency_key: idempotencyKey,
        is_duplicate: !!data.is_duplicate,
        order_payment_status: data.order_payment_status,
      });

      setSuccessResult({
        ...data,
        amount: numAmount,
        method,
        idempotencyKey,
      });

      if (onPaymentSuccess) {
        onPaymentSuccess(data);
      }
    } catch (err) {
      console.warn('Online payment collection failed, checking fallback:', err);
      // If offline or network error, save locally
      if (!syncManager.isOnline || err.message.includes('fetch')) {
        const localPayment = db.createPayment({
          id: generateULID(),
          order_id: selectedOrderId.trim(),
          store_id: store?.id || '',
          sales_rep_id: staff?.id || '',
          amount: numAmount,
          method,
          status: 'pending_sync',
          idempotency_key: idempotencyKey,
          notes: notes.trim() || 'Offline collection',
        });
        setSuccessResult({
          offline: true,
          amount: numAmount,
          method,
          idempotencyKey,
          payment: localPayment,
        });
      } else {
        setError(err.message || 'Terjadi kesalahan sistem saat memproses pembayaran');
      }
    } finally {
      setLoading(false);
    }
  };

  const getMethodBadge = (m) => {
    switch (m) {
      case 'cash':
        return { label: 'Tunai / Cash', icon: Banknote };
      case 'qris':
        return { label: 'QRIS', icon: QrCode };
      case 'bank_transfer':
        return { label: 'Transfer Bank', icon: CreditCard };
      case 'giro':
        return { label: 'Giro Bilyet', icon: FileText };
      default:
        return { label: m, icon: Banknote };
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerInfo}>
            <Text style={styles.headerTitle}>Penerimaan Pembayaran (Collection)</Text>
            <Text style={styles.headerSubtitle}>
              Pencatatan tagihan toko dengan perlindungan idempotency
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <X size={20} color="#64748b" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 40 }}>
          {/* Store Info Card */}
          <View style={styles.storeCard}>
            <View style={styles.storeIconWrap}>
              <Building size={20} color="#0284c7" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.storeName}>{store?.name || 'Toko Mitra FMCG'}</Text>
              <Text style={styles.storeAddress}>{store?.address || 'Bandung Raya'}</Text>
            </View>
            <View style={styles.staffBadge}>
              <ShieldCheck size={13} color="#059669" />
              <Text style={styles.staffBadgeText}>{staff?.name || 'Sales Rep'}</Text>
            </View>
          </View>

          {/* Success View */}
          {successResult ? (
            <View style={styles.successCard}>
              <View style={styles.successIconWrap}>
                <CheckCircle2 size={44} color="#059669" />
              </View>
              <Text style={styles.successTitle}>
                {successResult.is_duplicate ? 'Pembayaran Sudah Tercatat' : 'Penerimaan Berhasil Dicatat!'}
              </Text>
              <Text style={styles.successSubtitle}>
                {successResult.offline
                  ? 'Tersimpan di database offline perangkat. Akan disinkronkan otomatis saat online.'
                  : successResult.is_duplicate
                  ? 'Idempotency Key terdeteksi. Sistem mencegah pemotongan dobel.'
                  : 'Status tagihan order telah diperbarui di sistem transaksi RouteForce.'}
              </Text>

              {/* Receipt Summary */}
              <View style={styles.receiptBox}>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Nominal Diterima</Text>
                  <Text style={styles.receiptAmount}>
                    Rp {Number(successResult.amount).toLocaleString('id-ID')}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Metode Pembayaran</Text>
                  <Text style={styles.receiptValue}>
                    {getMethodBadge(successResult.method).label}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>No. Referensi Pesanan</Text>
                  <Text style={styles.receiptCode}>{selectedOrderId}</Text>
                </View>
                {successResult.order_payment_status && (
                  <View style={styles.receiptRow}>
                    <Text style={styles.receiptLabel}>Status Pembayaran Order</Text>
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
                        {successResult.order_payment_status === 'paid' ? 'LUNAS (PAID)' : 'SEBAGIAN (PARTIAL)'}
                      </Text>
                    </View>
                  </View>
                )}
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>Kunci Idempotency</Text>
                  <Text style={styles.receiptMuted}>{successResult.idempotencyKey}</Text>
                </View>
              </View>

              <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
                <Text style={styles.doneBtnText}>Selesai & Tutup</Text>
              </TouchableOpacity>
            </View>
          ) : (
            /* Collection Form */
            <View>
              {error ? (
                <View style={styles.errorBox}>
                  <AlertCircle size={18} color="#dc2626" />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              {/* Order Selection */}
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Pilih Order Tagihan / Faktur</Text>
                {availableOrders.length > 0 ? (
                  <View style={styles.orderList}>
                    {availableOrders.map((ord) => {
                      const isSelected = ord.id === selectedOrderId;
                      return (
                        <TouchableOpacity
                          key={ord.id}
                          style={[styles.orderOption, isSelected && styles.orderOptionSelected]}
                          onPress={() => handleSelectOrder(ord.id)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.orderOptionCode}>{ord.id}</Text>
                            <Text style={styles.orderOptionMeta}>
                              Rp {Number(ord.total_amount).toLocaleString('id-ID')} • {ord.status || 'Draft'}
                            </Text>
                          </View>
                          {isSelected && <CheckCircle2 size={18} color="#0284c7" />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}

                <View style={{ marginTop: 8 }}>
                  <Text style={styles.inputSubLabel}>Atau Masukkan ID Order:</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Contoh: ord-202609-001"
                    value={selectedOrderId}
                    onChangeText={setSelectedOrderId}
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              {/* Amount Input */}
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Nominal Pembayaran Diterima (Rp)</Text>
                <TextInput
                  style={[styles.input, styles.amountInput]}
                  keyboardType="numeric"
                  placeholder="0"
                  value={amount}
                  onChangeText={setAmount}
                  placeholderTextColor="#94a3b8"
                />

                {/* Quick amount shortcuts */}
                <View style={styles.quickAmounts}>
                  <TouchableOpacity
                    style={styles.quickPill}
                    onPress={() => handleQuickAmount('full')}
                  >
                    <Text style={styles.quickPillText}>Lunas Penuh</Text>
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
                    <Text style={styles.quickPillText}>50.000</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.quickPill}
                    onPress={() => handleQuickAmount(100000)}
                  >
                    <Text style={styles.quickPillText}>100.000</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Payment Method Selector */}
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Metode Pembayaran</Text>
                <View style={styles.methodGrid}>
                  {[
                    { key: 'cash', label: 'Tunai / Cash', icon: Banknote },
                    { key: 'qris', label: 'QRIS', icon: QrCode },
                    { key: 'bank_transfer', label: 'Transfer Bank', icon: CreditCard },
                    { key: 'giro', label: 'Giro Bilyet', icon: FileText },
                  ].map((m) => {
                    const isSelected = method === m.key;
                    const Icon = m.icon;
                    return (
                      <TouchableOpacity
                        key={m.key}
                        style={[styles.methodCard, isSelected && styles.methodCardActive]}
                        onPress={() => setMethod(m.key)}
                      >
                        <Icon size={20} color={isSelected ? '#0284c7' : '#64748b'} />
                        <Text style={[styles.methodLabel, isSelected && styles.methodLabelActive]}>
                          {m.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Reference No & Notes */}
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>No. Referensi / Bukti Setor (Opsional)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Contoh: TRF-BCA-88231 atau No. Giro"
                  value={referenceNo}
                  onChangeText={setReferenceNo}
                  placeholderTextColor="#94a3b8"
                />
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Catatan Lapangan (Opsional)</Text>
                <TextInput
                  style={[styles.input, { height: 64 }]}
                  placeholder="Catatan penagihan atau keterangan pelunasan..."
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  placeholderTextColor="#94a3b8"
                />
              </View>

              {/* Submit Button */}
              <TouchableOpacity
                style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
                onPress={handleSubmit}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <>
                    <ShieldCheck size={18} color="#ffffff" />
                    <Text style={styles.submitBtnText}>Konfirmasi Terima Pembayaran</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerInfo: {
    flex: 1,
    paddingRight: 12,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  body: {
    flex: 1,
    padding: 16,
  },
  storeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
    gap: 12,
  },
  storeIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  storeAddress: {
    fontSize: 12,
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
  section: {
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  inputSubLabel: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 4,
  },
  orderList: {
    gap: 8,
  },
  orderOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  orderOptionSelected: {
    borderColor: '#0284c7',
    backgroundColor: '#f0f9ff',
  },
  orderOptionCode: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  orderOptionMeta: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  amountInput: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  quickAmounts: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  quickPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  quickPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  methodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  methodCard: {
    flex: 1,
    minWidth: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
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
    paddingVertical: 14,
    borderRadius: 10,
    marginTop: 8,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  submitBtnDisabled: {
    backgroundColor: '#94a3b8',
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
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  successIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  successSubtitle: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  receiptBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 14,
    marginVertical: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receiptLabel: {
    fontSize: 12,
    color: '#64748b',
  },
  receiptAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: '#059669',
  },
  receiptValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  receiptCode: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0284c7',
  },
  receiptMuted: {
    fontSize: 10,
    color: '#94a3b8',
    fontFamily: 'monospace',
    maxWidth: '55%',
  },
  statusPill: {
    paddingHorizontal: 8,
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
  doneBtn: {
    backgroundColor: '#0f172a',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
  },
  doneBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
