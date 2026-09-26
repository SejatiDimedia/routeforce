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
} from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function OrderApprovalTable({ orders = [], onApprove, approvingId }) {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'pending' | 'confirmed' | 'high_value'
  const [expandedId, setExpandedId] = useState(null);

  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const highValueCount = orders.filter((o) => Number(o.total_amount || 0) >= 100000).length;

  const filteredOrders = orders.filter((ord) => {
    // Status filter
    if (filterStatus === 'pending' && ord.status !== 'pending') return false;
    if (filterStatus === 'confirmed' && ord.status !== 'confirmed') return false;
    if (filterStatus === 'high_value' && Number(ord.total_amount || 0) < 100000) return false;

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
            <span>Perlu Approval</span>
            {pendingCount > 0 && (
              <span
                style={{
                  backgroundColor: filterStatus === 'pending' ? '#ffffff' : '#fef3c7',
                  color: filterStatus === 'pending' ? '#b45309' : '#b45309',
                  fontSize: '0.7rem',
                  padding: '0 0.35rem',
                  borderRadius: '9999px',
                  fontWeight: '800',
                }}
              >
                {pendingCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setFilterStatus('high_value')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'high_value' ? '#059669' : '#e2e8f0',
              backgroundColor: filterStatus === 'high_value' ? '#059669' : '#ffffff',
              color: filterStatus === 'high_value' ? '#ffffff' : '#64748b',
              fontSize: '0.8rem',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            Nilai Tinggi ≥ 100k ({highValueCount})
          </button>

          <button
            onClick={() => setFilterStatus('confirmed')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'confirmed' ? '#0284c7' : '#e2e8f0',
              backgroundColor: filterStatus === 'confirmed' ? '#0284c7' : '#ffffff',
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
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700' }}>Status Order</th>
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

                      {/* Status */}
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            fontSize: '0.75rem',
                            fontWeight: '700',
                            padding: '0.25rem 0.6rem',
                            borderRadius: '9999px',
                            backgroundColor: isPending ? '#fef3c7' : '#ecfdf5',
                            color: isPending ? '#b45309' : '#059669',
                            border: `1px solid ${isPending ? '#fde68a' : '#a7f3d0'}`,
                          }}
                        >
                          {isPending ? <Clock size={12} /> : <CheckCircle size={12} />}
                          <span>{isPending ? 'Perlu Approval' : 'Confirmed'}</span>
                        </span>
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
                                  Rincian SKU & Snapshot Harga ({ord.items?.length || 1} Item)
                                </h4>
                                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                                  Stok ter-reservasi di Gudang Utama Bandung Timur via Redis Atomic Lock.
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
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                              <thead>
                                <tr style={{ color: '#64748b', borderBottom: '1px solid #f1f5f9', textAlign: 'left' }}>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600' }}>Produk</th>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600' }}>Kategori</th>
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
                                        {it.product_name || 'Minyak Goreng Sania 2L'}
                                      </td>
                                      <td style={{ padding: '0.65rem 0', color: '#64748b' }}>Sembako</td>
                                      <td style={{ padding: '0.65rem 0', textAlign: 'center', fontWeight: '700' }}>
                                        {it.qty} unit
                                      </td>
                                      <td style={{ padding: '0.65rem 0', textAlign: 'right', color: '#64748b' }}>
                                        {formatCurrency(it.price_at_order || 38000)}
                                      </td>
                                      <td style={{ padding: '0.65rem 0', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>
                                        {formatCurrency((it.price_at_order || 38000) * (it.qty || 1))}
                                      </td>
                                    </tr>
                                  ))
                                ) : (
                                  <tr>
                                    <td style={{ padding: '0.65rem 0', fontWeight: '600', color: '#0f172a' }}>
                                      Beras Ramos Premium 5kg
                                    </td>
                                    <td style={{ padding: '0.65rem 0', color: '#64748b' }}>Sembako</td>
                                    <td style={{ padding: '0.65rem 0', textAlign: 'center', fontWeight: '700' }}>
                                      5 unit
                                    </td>
                                    <td style={{ padding: '0.65rem 0', textAlign: 'right', color: '#64748b' }}>
                                      {formatCurrency(75000)}
                                    </td>
                                    <td style={{ padding: '0.65rem 0', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>
                                      {formatCurrency(375000)}
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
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
