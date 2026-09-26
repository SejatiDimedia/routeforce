import React, { useState } from 'react';
import { CheckCircle, AlertTriangle, Clock, XCircle, Search, Filter } from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function OrderApprovalTable({ orders = [], onApprove, approvingId }) {
  const [filterType, setFilterType] = useState('all'); // 'all' | 'pending' | 'high_value' | 'confirmed'
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState(null);

  const filteredOrders = orders.filter((o) => {
    // Search match
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchId = o.id.toLowerCase().includes(term);
      const matchStore = (o.store_id || '').toLowerCase().includes(term);
      if (!matchId && !matchStore) return false;
    }

    if (filterType === 'pending') return o.status === 'pending';
    if (filterType === 'high_value') return Number(o.total_amount || 0) >= 100000;
    if (filterType === 'confirmed') return o.status === 'confirmed';
    return true;
  });

  const getStatusBadge = (status) => {
    switch (status) {
      case 'confirmed':
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            padding: '0.25rem 0.55rem',
            borderRadius: '9999px',
            fontSize: '0.72rem',
            fontWeight: '600',
            backgroundColor: 'rgba(16, 185, 129, 0.1)',
            color: '#10b981',
            border: '1px solid rgba(16, 185, 129, 0.2)',
          }}>
            <CheckCircle size={12} /> Confirmed
          </span>
        );
      case 'pending':
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            padding: '0.25rem 0.55rem',
            borderRadius: '9999px',
            fontSize: '0.72rem',
            fontWeight: '600',
            backgroundColor: 'rgba(245, 158, 11, 0.1)',
            color: '#f59e0b',
            border: '1px solid rgba(245, 158, 11, 0.2)',
          }}>
            <Clock size={12} /> Pending Approval
          </span>
        );
      case 'cancelled':
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            padding: '0.25rem 0.55rem',
            borderRadius: '9999px',
            fontSize: '0.72rem',
            fontWeight: '600',
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            color: '#ef4444',
            border: '1px solid rgba(239, 68, 68, 0.2)',
          }}>
            <XCircle size={12} /> Cancelled
          </span>
        );
      default:
        return (
          <span style={{
            padding: '0.25rem 0.55rem',
            borderRadius: '9999px',
            fontSize: '0.72rem',
            fontWeight: '600',
            backgroundColor: '#334155',
            color: '#cbd5e1',
          }}>
            {status}
          </span>
        );
    }
  };

  return (
    <div style={{
      backgroundColor: '#1e293b',
      border: '1px solid #334155',
      borderRadius: '10px',
      padding: '1.5rem',
      marginBottom: '1.75rem',
    }}>
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem',
        marginBottom: '1.25rem',
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700', color: '#f8fafc' }}>
            Manajemen & Persetujuan Order (Order Approvals)
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#94a3b8' }}>
            Verifikasi dan berikan persetujuan (*approval*) untuk pesanan bernilai tinggi dari sales rep
          </p>
        </div>

        {/* Filter Tabs & Search */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            backgroundColor: '#0f172a',
            border: '1px solid #334155',
            borderRadius: '6px',
            padding: '0.3rem 0.6rem',
            gap: '0.4rem',
          }}>
            <Search size={14} color="#64748b" />
            <input
              type="text"
              placeholder="Cari order ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                backgroundColor: 'transparent',
                border: 'none',
                color: '#f8fafc',
                fontSize: '0.82rem',
                outline: 'none',
                width: '140px',
              }}
            />
          </div>

          <div style={{
            display: 'flex',
            backgroundColor: '#0f172a',
            borderRadius: '6px',
            padding: '0.2rem',
            border: '1px solid #334155',
          }}>
            <button
              onClick={() => setFilterType('all')}
              style={{
                padding: '0.35rem 0.65rem',
                borderRadius: '4px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.78rem',
                fontWeight: '600',
                backgroundColor: filterType === 'all' ? '#2563eb' : 'transparent',
                color: filterType === 'all' ? '#fff' : '#94a3b8',
              }}
            >
              Semua ({orders.length})
            </button>
            <button
              onClick={() => setFilterType('pending')}
              style={{
                padding: '0.35rem 0.65rem',
                borderRadius: '4px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.78rem',
                fontWeight: '600',
                backgroundColor: filterType === 'pending' ? '#f59e0b' : 'transparent',
                color: filterType === 'pending' ? '#0f172a' : '#94a3b8',
              }}
            >
              Perlu Approval
            </button>
            <button
              onClick={() => setFilterType('high_value')}
              style={{
                padding: '0.35rem 0.65rem',
                borderRadius: '4px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.78rem',
                fontWeight: '600',
                backgroundColor: filterType === 'high_value' ? '#3b82f6' : 'transparent',
                color: filterType === 'high_value' ? '#fff' : '#94a3b8',
              }}
            >
              ≥ Rp 100k
            </button>
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #334155', color: '#94a3b8', textAlign: 'left' }}>
              <th style={{ padding: '0.75rem 0.5rem', fontWeight: '600' }}>Order ID (ULID)</th>
              <th style={{ padding: '0.75rem 0.5rem', fontWeight: '600' }}>Channel</th>
              <th style={{ padding: '0.75rem 0.5rem', fontWeight: '600' }}>Waktu Buat</th>
              <th style={{ padding: '0.75rem 0.5rem', fontWeight: '600' }}>Items</th>
              <th style={{ padding: '0.75rem 0.5rem', fontWeight: '600' }}>Total Nilai</th>
              <th style={{ padding: '0.75rem 0.5rem', fontWeight: '600' }}>Status</th>
              <th style={{ padding: '0.75rem 0.5rem', fontWeight: '600', textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                  Tidak ada order yang sesuai dengan filter.
                </td>
              </tr>
            ) : (
              filteredOrders.map((ord) => {
                const isHighValue = Number(ord.total_amount || 0) >= 100000;
                const canApprove = ord.status === 'pending';
                const isExpanded = expandedOrderId === ord.id;
                const formattedDate = ord.created_at
                  ? new Date(ord.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
                  : '-';

                return (
                  <React.Fragment key={ord.id}>
                    <tr
                      style={{
                        borderBottom: '1px solid #334155',
                        backgroundColor: isHighValue && canApprove ? 'rgba(245, 158, 11, 0.03)' : 'transparent',
                      }}
                    >
                      <td style={{ padding: '0.75rem 0.5rem', fontFamily: 'monospace', color: '#f8fafc', fontWeight: '600' }}>
                        {ord.id}
                        {isHighValue && (
                          <span style={{
                            marginLeft: '0.4rem',
                            fontSize: '0.68rem',
                            fontWeight: '700',
                            backgroundColor: '#854d0e',
                            color: '#fef08a',
                            padding: '0.15rem 0.4rem',
                            borderRadius: '3px',
                          }}>
                            HIGH VALUE
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', color: '#94a3b8', textTransform: 'capitalize' }}>
                        {ord.channel || 'field_visit'}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', color: '#94a3b8' }}>
                        {formattedDate}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', color: '#f8fafc' }}>
                        <button
                          onClick={() => setExpandedOrderId(isExpanded ? null : ord.id)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#38bdf8',
                            cursor: 'pointer',
                            fontSize: '0.8rem',
                            textDecoration: 'underline',
                            padding: 0,
                          }}
                        >
                          {ord.items ? `${ord.items.length} item(s)` : 'Lihat'}
                        </button>
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', fontWeight: '700', color: isHighValue ? '#38bdf8' : '#f8fafc' }}>
                        {formatCurrency(ord.total_amount)}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem' }}>
                        {getStatusBadge(ord.status)}
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>
                        {canApprove ? (
                          <button
                            onClick={() => onApprove(ord.id)}
                            disabled={approvingId === ord.id}
                            style={{
                              backgroundColor: '#10b981',
                              color: '#fff',
                              border: 'none',
                              padding: '0.35rem 0.75rem',
                              borderRadius: '6px',
                              cursor: approvingId === ord.id ? 'not-allowed' : 'pointer',
                              fontWeight: '600',
                              fontSize: '0.78rem',
                              boxShadow: '0 2px 4px rgba(16, 185, 129, 0.2)',
                            }}
                          >
                            {approvingId === ord.id ? 'Menyetujui...' : 'Approve Order'}
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>-</span>
                        )}
                      </td>
                    </tr>

                    {/* Expanded details row */}
                    {isExpanded && ord.items && (
                      <tr style={{ backgroundColor: '#0f172a', borderBottom: '1px solid #334155' }}>
                        <td colSpan={7} style={{ padding: '0.75rem 1.25rem' }}>
                          <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: '0.5rem' }}>
                            <strong>Detail Rincian Produk:</strong>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                            {ord.items.map((it, i) => (
                              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1', fontSize: '0.8rem' }}>
                                <span>• {it.product_name || it.product_id} (Qty: {it.qty})</span>
                                <span>{formatCurrency(it.price_at_order)} / unit → <strong>{formatCurrency(it.subtotal || it.qty * it.price_at_order)}</strong></span>
                              </div>
                            ))}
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
