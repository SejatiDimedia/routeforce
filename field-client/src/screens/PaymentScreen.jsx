import React, { useState, useEffect } from 'react';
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
  Clock,
  Check,
} from 'lucide-react';
import { generateULID } from '../lib/ulid.js';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';

export default function PaymentScreen({
  selectedStore,
  selectedOrder,
  staff,
  onBack,
  onComplete,
}) {
  const [store, setStore] = useState(selectedStore || db.getStores()[0]);
  const [availableOrders, setAvailableOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(selectedOrder?.id || '');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash'); // 'cash' | 'qris' | 'bank_transfer' | 'giro'
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successResult, setSuccessResult] = useState(null);

  useEffect(() => {
    const currentStore = selectedStore || db.getStores()[0];
    setStore(currentStore);

    const localOrders = db.getOrders();
    const storeOrders = currentStore ? localOrders.filter((o) => o.store_id === currentStore.id) : localOrders;
    setAvailableOrders(storeOrders);

    if (selectedOrder) {
      setSelectedOrderId(selectedOrder.id);
      setAmount(String(selectedOrder.total_amount || ''));
    } else if (storeOrders.length > 0) {
      setSelectedOrderId(storeOrders[0].id);
      setAmount(String(storeOrders[0].total_amount || ''));
    } else {
      setSelectedOrderId('');
      setAmount('');
    }
  }, [selectedStore, selectedOrder]);

  const currentOrder = availableOrders.find((o) => o.id === selectedOrderId) || selectedOrder;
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
      setError('Pilih atau masukkan ID Order faktur');
      return;
    }
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      setError('Nominal pembayaran harus lebih besar dari 0');
      return;
    }

    setLoading(true);
    setError('');

    // Unique transaction validation reference
    const clientTransactionRef = `pay-${selectedOrderId}-${generateULID()}`;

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
        throw new Error(data.error || 'Gagal memproses penerimaan pembayaran');
      }

      // Record in offline database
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
        timestamp: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
      });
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
          notes: notes.trim() || 'Penerimaan offline lapangan',
        });
        setSuccessResult({
          offline: true,
          amount: numAmount,
          method,
          clientTransactionRef,
          payment: localPayment,
          timestamp: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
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
    <ScrollView style={styles.container}>
      {/* Back button matching Checkin & Order */}
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <ArrowLeft size={16} color="#0284c7" />
        <Text style={styles.backBtnText}>Kembali ke Rute</Text>
      </TouchableOpacity>

      {/* Screen Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Penerimaan Pembayaran</Text>
        <Text style={styles.subtitle}>
          Pencatatan pelunasan tagihan toko & bukti pembayaran resmi
        </Text>
      </View>

      {/* Store Information Card */}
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

      {/* Success View / Tanda Terima Digital */}
      {successResult ? (
        <View style={styles.successCard}>
          <View style={styles.successIconWrap}>
            <CheckCircle2 size={44} color="#059669" />
          </View>
          <Text style={styles.successTitle}>
            {successResult.is_duplicate ? 'Pembayaran Sudah Pernah Tercatat' : 'Penerimaan Berhasil Dicatat!'}
          </Text>
          <Text style={styles.successSubtitle}>
            {successResult.offline
              ? 'Tersimpan aman di memori perangkat. Akan disinkronkan otomatis ke server saat terhubung internet.'
              : successResult.is_duplicate
              ? 'Transaksi dengan nomor referensi ini sudah tercatat sebelumnya. Sistem mencegah pencatatan pembayaran ganda.'
              : 'Status tagihan pesanan telah diperbarui secara resmi di sistem transaksi RouteForce.'}
          </Text>

          {/* Receipt Box */}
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
              <Text style={styles.receiptLabel}>No. Faktur Pesanan</Text>
              <Text style={styles.receiptCode}>{selectedOrderId}</Text>
            </View>
            {successResult.order_payment_status && (
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Status Pembayaran Faktur</Text>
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
              <Text style={styles.receiptLabel}>No. Referensi Pembayaran</Text>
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

          {/* Section 1: Order / Invoice Selection */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Pilih Tagihan / Faktur Toko</Text>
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
                          Total: Rp {Number(ord.total_amount).toLocaleString('id-ID')}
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
            ) : null}

            <View style={{ marginTop: 8 }}>
              <Text style={styles.inputSubLabel}>Atau Masukkan Nomor Faktur Pesanan:</Text>
              <TextInput
                style={styles.input}
                placeholder="Contoh: ord-202609-001"
                value={selectedOrderId}
                onChangeText={setSelectedOrderId}
                placeholderTextColor="#94a3b8"
              />
            </View>
          </View>

          {/* Section 2: Nominal Pembayaran */}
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

            {/* Quick shortcuts */}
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
            <Text style={styles.sectionLabel}>No. Bukti / Referensi Setor (Opsional)</Text>
            <TextInput
              style={styles.input}
              placeholder="Contoh: Bukti Transfer BCA atau No. Seri Giro"
              value={referenceNo}
              onChangeText={setReferenceNo}
              placeholderTextColor="#94a3b8"
            />
          </View>

          {/* Section 5: Notes */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Catatan Petugas Lapangan (Opsional)</Text>
            <TextInput
              style={[styles.input, { height: 60 }]}
              placeholder="Keterangan penagihan toko atau pelunasan..."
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
    borderRadius: 10,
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
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 2,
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
});
