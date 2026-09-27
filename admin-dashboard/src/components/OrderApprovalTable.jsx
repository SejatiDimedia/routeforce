import React, { useState } from 'react';
import {
  Search,
  CheckCircle,
  Clock,
  Package,
  ChevronDown,
  ChevronUp,
  MapPin,
  ExternalLink,
  CreditCard,
  Banknote,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function OrderApprovalTable({
  orders = [],
  onApprove,
  approvingId,
  onCollectPayment,
}) {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'pending' | 'confirmed' | 'high_value' | 'unpaid' | 'paid'
  const [expandedId, setExpandedId] = useState(null);

  // Payment form states per order
  const [paymentAmounts, setPaymentAmounts] = useState({});
  const [paymentMethods, setPaymentMethods] = useState({});
  const [payingOrderId, setPayingOrderId] = useState(null);

  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const unpaidCount = orders.filter((o) => o.payment_status === 'unpaid' || o.payment_status === 'partial').length;
  const highValueCount = orders.filter((o) => Number(o.total_amount || 0) >= 100000).length;

  const filteredOrders = orders.filter((ord) => {
    // Status filter
    if (filterStatus === 'pending' && ord.status !== 'pending') return false;
    if (filterStatus === 'confirmed' && ord.status !== 'confirmed') return false;
    if (filterStatus === 'high_value' && Number(ord.total_amount || 0) < 100000) return false;
    if (filterStatus === 'unpaid' && ord.payment_status === 'paid') return false;
    if (filterStatus === 'paid' && ord.payment_status !== 'paid') return false;

    // Search filter
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchId = ord.id?.toLowerCase().includes(q);
      const matchStore = (ord.store_name || ord.store_id || '').toLowerCase().includes(q);
      const matchChannel = (ord.channel || '').toLowerCase().includes(q);
      if (!matchId && !matchStore && !matchChannel) return false;
    }
    return true;
  });

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const handlePaymentSubmit = async (ord) => {
    if (!onCollectPayment) return;
    const amount = Number(paymentAmounts[ord.id] || ord.total_amount || 0);
    const method = paymentMethods[ord.id] || 'cash';
    const idempotencyKey = `pay-${ord.id}-${Date.now()}`;

    setPayingOrderId(ord.id);
    try {
      await onCollectPayment(ord.id, amount, method, idempotencyKey);
    } finally {
      setPayingOrderId(null);
    }
  };

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        border: '1px solid #e2e8f0',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
      }}
    >
      {/* Table Controls & Filter Bar */}
      <div
        style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          backgroundColor: '#fafbfc',
        }}
      >
        {/* Status Filter Pills */}
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          <button
            onClick={() => setFilterStatus('all')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'all' ? '#0284c7' : '#e2e8f0',
              backgroundColor: filterStatus === 'all' ? '#0284c7' : '#ffffff',
              color: filterStatus === 'all' ? '#ffffff' : '#64748b',
              fontSize: '0.8rem',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            Semua ({orders.length})
          </button>

          <button
            onClick={() => setFilterStatus('pending')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'pending' ? '#d97706' : '#e2e8f0',
              backgroundColor: filterStatus === 'pending' ? '#d97706' : '#ffffff',
              color: filterStatus === 'pending' ? '#ffffff' : '#64748b',
              fontSize: '0.8rem',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              transition: 'all 0.15s ease',
            }}
          >
            <Clock size={13} />
            <span>Perlu Approval ({pendingCount})</span>
          </button>

          <button
            onClick={() => setFilterStatus('unpaid')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'unpaid' ? '#e11d48' : '#e2e8f0',
              backgroundColor: filterStatus === 'unpaid' ? '#e11d48' : '#ffffff',
              color: filterStatus === 'unpaid' ? '#ffffff' : '#64748b',
              fontSize: '0.8rem',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              transition: 'all 0.15s ease',
            }}
          >
            <CreditCard size={13} />
            <span>Tagihan Piutang ({unpaidCount})</span>
          </button>

          <button
            onClick={() => setFilterStatus('confirmed')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'confirmed' ? '#059669' : '#e2e8f0',
              backgroundColor: filterStatus === 'confirmed' ? '#059669' : '#ffffff',
              color: filterStatus === 'confirmed' ? '#ffffff' : '#64748b',
              fontSize: '0.8rem',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            Terkonfirmasi
          </button>
        </div>

        {/* Search Input */}
        <div style={{ position: 'relative', width: '280px' }}>
          <Search
            size={15}
            color="#94a3b8"
            style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            placeholder="Cari Order ID atau Toko..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '0.45rem 0.75rem 0.45rem 2rem',
              fontSize: '0.82rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>
      </div>

      {/* Main Ledger Table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700' }}>Order ID (ULID)</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700' }}>Outlet Pelanggan</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700' }}>Channel</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700' }}>Waktu Transaksi</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700' }}>Total Nilai</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700' }}>Status & Tagihan</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', textAlign: 'right' }}>Aksi Supervisor</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#64748b' }}>
                  <Package size={32} color="#cbd5e1" style={{ margin: '0 auto 0.75rem', display: 'block' }} />
                  <div style={{ fontWeight: '600', color: '#0f172a' }}>Tidak ada pesanan yang sesuai filter</div>
                  <div style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                    Coba sesuaikan kata kunci pencarian atau ganti filter status di atas.
                  </div>
                </td>
              </tr>
            ) : (
              filteredOrders.map((ord) => {
                const isPending = ord.status === 'pending';
                const isHighValue = Number(ord.total_amount || 0) >= 100000;
                const isExpanded = expandedId === ord.id;
                const isPaid = ord.payment_status === 'paid';
                const isPartial = ord.payment_status === 'partial';

                const formattedDate = ord.created_at
                  ? new Date(ord.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
                  : '-';
                const storeDisplay = ord.store_name || (ord.store_id === 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33' ? 'Toko Berkah Jaya' : 'Toko Mandiri Sejahtera');

                return (
                  <React.Fragment key={ord.id}>
                    <tr
                      style={{
                        borderBottom: '1px solid #e2e8f0',
                        backgroundColor: isExpanded ? '#f8fafc' : isPending ? '#fffdf7' : '#ffffff',
                        transition: 'background-color 0.15s ease',
                      }}
                    >
                      {/* Order ID */}
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <button
                            onClick={() => toggleExpand(ord.id)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#64748b',
                              cursor: 'pointer',
                              padding: '2px',
                              display: 'flex',
                              alignItems: 'center',
                            }}
                          >
                            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                          </button>
                          <code style={{ fontFamily: 'monospace', fontWeight: '700', color: '#0284c7', fontSize: '0.82rem' }}>
                            {ord.id}
                          </code>
                        </div>
                      </td>

                      {/* Store */}
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <div style={{ fontWeight: '700', color: '#0f172a' }}>{storeDisplay}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Bandung, Jawa Barat</div>
                      </td>

                      {/* Channel */}
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: '600',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            backgroundColor: ord.channel === 'field_visit' ? '#eff6ff' : '#f5f3ff',
                            color: ord.channel === 'field_visit' ? '#0284c7' : '#7c3aed',
                          }}
                        >
                          {ord.channel === 'field_visit' ? 'Kunjungan Sales' : 'Self-Order Toko'}
                        </span>
                      </td>

                      {/* Time */}
                      <td style={{ padding: '1rem 1.25rem', color: '#64748b', fontSize: '0.8rem' }}>
                        {formattedDate}
                      </td>

                      {/* Amount */}
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span style={{ fontWeight: '800', color: '#0f172a', fontSize: '0.92rem' }}>
                            {formatCurrency(ord.total_amount)}
                          </span>
                          {isHighValue && (
                            <span
                              style={{
                                fontSize: '0.65rem',
                                fontWeight: '700',
                                backgroundColor: '#fee2e2',
                                color: '#b91c1c',
                                padding: '0.1rem 0.35rem',
                                borderRadius: '3px',
                              }}
                            >
                              High Value
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Status Order & Tagihan */}
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          {/* Order Status */}
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              fontSize: '0.74rem',
                              fontWeight: '700',
                              padding: '0.2rem 0.55rem',
                              borderRadius: '9999px',
                              width: 'fit-content',
                              backgroundColor: isPending ? '#fef3c7' : '#ecfdf5',
                              color: isPending ? '#b45309' : '#059669',
                              border: `1px solid ${isPending ? '#fde68a' : '#a7f3d0'}`,
                            }}
                          >
                            {isPending ? <Clock size={11} /> : <CheckCircle size={11} />}
                            <span>{isPending ? 'Perlu Approval' : 'Confirmed'}</span>
                          </span>

                          {/* Payment Collection Status */}
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              fontSize: '0.7rem',
                              fontWeight: '700',
                              padding: '0.15rem 0.5rem',
                              borderRadius: '4px',
                              width: 'fit-content',
                              backgroundColor: isPaid ? '#ecfdf5' : isPartial ? '#eff6ff' : '#f8fafc',
                              color: isPaid ? '#059669' : isPartial ? '#0284c7' : '#64748b',
                              border: `1px solid ${isPaid ? '#a7f3d0' : isPartial ? '#bfdbfe' : '#e2e8f0'}`,
                            }}
                          >
                            <CreditCard size={11} />
                            <span>{isPaid ? 'Lunas' : isPartial ? 'Bayar Sebagian' : 'Belum Lunas'}</span>
                          </span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'right' }}>
                        {isPending ? (
                          <button
                            onClick={() => onApprove(ord.id)}
                            disabled={approvingId === ord.id}
                            style={{
                              backgroundColor: '#0284c7',
                              color: '#ffffff',
                              border: 'none',
                              padding: '0.45rem 0.9rem',
                              borderRadius: '6px',
                              fontSize: '0.8rem',
                              fontWeight: '700',
                              cursor: approvingId === ord.id ? 'not-allowed' : 'pointer',
                              boxShadow: '0 1px 2px rgba(2, 132, 199, 0.3)',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {approvingId === ord.id ? 'Memproses...' : 'Setujui Order'}
                          </button>
                        ) : (
                          <button
                            onClick={() => toggleExpand(ord.id)}
                            style={{
                              backgroundColor: '#ffffff',
                              color: '#475569',
                              border: '1px solid #cbd5e1',
                              padding: '0.35rem 0.75rem',
                              borderRadius: '6px',
                              fontSize: '0.78rem',
                              fontWeight: '600',
                              cursor: 'pointer',
                            }}
                          >
                            {isExpanded ? 'Tutup Rincian' : 'Lihat Rincian'}
                          </button>
                        )}
                      </td>
                    </tr>

                    {/* Expandable Order Detail Drawer / Sub-row */}
                    {isExpanded && (
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                        <td colSpan={7} style={{ padding: '1.25rem 2rem' }}>
                          <div
                            style={{
                              backgroundColor: '#ffffff',
                              border: '1px solid #e2e8f0',
                              borderRadius: '8px',
                              padding: '1.25rem',
                              boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
                              <div>
                                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '700', color: '#0f172a' }}>
                                  Rincian SKU & Snapshot Harga ({ord.items ? ord.items.length : 0} Item)
                                </h4>
                                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                                  Stok teralokasi dan diamankan di Gudang Utama Bandung Timur.
                                </div>
                              </div>

                              {isPending && (
                                <button
                                  onClick={() => onApprove(ord.id)}
                                  disabled={approvingId === ord.id}
                                  style={{
                                    backgroundColor: '#059669',
                                    color: '#ffffff',
                                    border: 'none',
                                    padding: '0.5rem 1.1rem',
                                    borderRadius: '6px',
                                    fontSize: '0.82rem',
                                    fontWeight: '700',
                                    cursor: approvingId === ord.id ? 'not-allowed' : 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                  }}
                                >
                                  <CheckCircle size={15} />
                                  <span>{approvingId === ord.id ? 'Memproses...' : 'Setujui & Terbitkan ke Gudang'}</span>
                                </button>
                              )}
                            </div>

                            {/* Items table */}
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', marginBottom: '1.5rem' }}>
                              <thead>
                                <tr style={{ color: '#64748b', borderBottom: '1px solid #f1f5f9', textAlign: 'left' }}>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600' }}>Produk</th>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600' }}>SKU / Kategori</th>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600', textAlign: 'center' }}>Kuantitas</th>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600', textAlign: 'right' }}>Harga Snapshot</th>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600', textAlign: 'right' }}>Subtotal</th>
                                </tr>
                              </thead>
                              <tbody>
                                {ord.items && ord.items.length > 0 ? (
                                  ord.items.map((it, idx) => (
                                    <tr key={it.id || idx} style={{ borderBottom: '1px solid #f8fafc' }}>
                                      <td style={{ padding: '0.65rem 0', fontWeight: '600', color: '#0f172a' }}>
                                        {it.product_name || `Produk #${it.product_id?.substring(0, 8)}`}
                                      </td>
                                      <td style={{ padding: '0.65rem 0', color: '#64748b' }}>
                                        {it.product_sku || 'Sembako'}
                                      </td>
                                      <td style={{ padding: '0.65rem 0', textAlign: 'center', fontWeight: '700' }}>
                                        {it.qty} unit
                                      </td>
                                      <td style={{ padding: '0.65rem 0', textAlign: 'right', color: '#64748b' }}>
                                        {formatCurrency(it.price_at_order || 0)}
                                      </td>
                                      <td style={{ padding: '0.65rem 0', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>
                                        {formatCurrency(it.subtotal != null ? it.subtotal : (it.price_at_order || 0) * (it.qty || 1))}
                                      </td>
                                    </tr>
                                  ))
                                ) : (
                                  <tr>
                                    <td colSpan={5} style={{ padding: '1.25rem 0', textAlign: 'center', color: '#64748b', fontStyle: 'italic' }}>
                                      Tidak ada rincian item produk untuk pesanan ini.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>

                            {/* Payment Settlement & Collection Section (Fase 8) */}
                            <div
                              style={{
                                backgroundColor: '#f8fafc',
                                borderRadius: '8px',
                                border: '1px solid #e2e8f0',
                                padding: '1rem 1.25rem',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                  <CreditCard size={16} color="#0284c7" />
                                  <span style={{ fontWeight: '700', fontSize: '0.85rem', color: '#0f172a' }}>
                                    Penagihan & Status Pelunasan Faktur (Payment Collection)
                                  </span>
                                </div>
                                <span
                                  style={{
                                    fontSize: '0.72rem',
                                    fontWeight: '700',
                                    padding: '0.15rem 0.5rem',
                                    borderRadius: '4px',
                                    backgroundColor: isPaid ? '#ecfdf5' : isPartial ? '#eff6ff' : '#f1f5f9',
                                    color: isPaid ? '#059669' : isPartial ? '#0284c7' : '#64748b',
                                    border: `1px solid ${isPaid ? '#a7f3d0' : isPartial ? '#bfdbfe' : '#e2e8f0'}`,
                                  }}
                                >
                                  {isPaid ? 'Lunas' : isPartial ? 'Bayar Sebagian' : 'Belum Lunas'}
                                </span>
                              </div>

                              {isPaid ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#059669', fontSize: '0.8rem', fontWeight: '600' }}>
                                  <CheckCircle2 size={16} />
                                  <span>Faktur pesanan ini telah LUNAS terbayar secara penuh.</span>
                                </div>
                              ) : (
                                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', marginTop: '0.5rem' }}>
                                  <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                                    Total Tagihan: <strong style={{ color: '#0f172a' }}>{formatCurrency(ord.total_amount)}</strong>
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Nominal (Rp):</span>
                                    <input
                                      type="number"
                                      placeholder={String(ord.total_amount)}
                                      value={paymentAmounts[ord.id] != null ? paymentAmounts[ord.id] : ord.total_amount}
                                      onChange={(e) => setPaymentAmounts({ ...paymentAmounts, [ord.id]: e.target.value })}
                                      style={{
                                        width: '120px',
                                        padding: '0.35rem 0.5rem',
                                        fontSize: '0.8rem',
                                        borderRadius: '6px',
                                        border: '1px solid #cbd5e1',
                                      }}
                                    />
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Metode:</span>
                                    <select
                                      value={paymentMethods[ord.id] || 'cash'}
                                      onChange={(e) => setPaymentMethods({ ...paymentMethods, [ord.id]: e.target.value })}
                                      style={{
                                        padding: '0.35rem 0.5rem',
                                        fontSize: '0.8rem',
                                        borderRadius: '6px',
                                        border: '1px solid #cbd5e1',
                                        backgroundColor: '#ffffff',
                                      }}
                                    >
                                      <option value="cash">Tunai (Cash)</option>
                                      <option value="transfer">Transfer Bank</option>
                                      <option value="qris">QRIS</option>
                                    </select>
                                  </div>

                                  <button
                                    onClick={() => handlePaymentSubmit(ord)}
                                    disabled={payingOrderId === ord.id}
                                    style={{
                                      backgroundColor: '#0284c7',
                                      color: '#ffffff',
                                      border: 'none',
                                      padding: '0.4rem 0.85rem',
                                      borderRadius: '6px',
                                      fontSize: '0.8rem',
                                      fontWeight: '700',
                                      cursor: payingOrderId === ord.id ? 'not-allowed' : 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.35rem',
                                    }}
                                  >
                                    <Banknote size={14} />
                                    <span>{payingOrderId === ord.id ? 'Memproses...' : 'Terima Pembayaran'}</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
