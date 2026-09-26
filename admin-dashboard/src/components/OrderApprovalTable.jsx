import React, { useState } from 'react';
import {
  CheckCircle,
  AlertTriangle,
  Clock,
  XCircle,
  Search,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  DollarSign,
  Package,
  Calendar,
  Send,
} from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function OrderApprovalTable({ orders = [], onApprove, approvingId }) {
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'notes' | 'history'
  const [noteText, setNoteText] = useState('');
  const [savedNotes, setSavedNotes] = useState([
    {
      id: 1,
      author: 'Siti Supervisor (Area Manager)',
      title: 'Verifikasi Pesanan Prioritas Toko Berkah Jaya',
      text: 'Order 5 karung Beras Ramos sudah diverifikasi via telepon ke pemilik toko. Stok di Gudang Utama Bandung Timur mencukupi (tersedia 80 unit). Order siap diproses picking.',
      tag: 'Order Approval',
      time: '10 menit yang lalu',
      theme: 'mint', // Mint tint matching reference
    },
    {
      id: 2,
      author: 'Budi Sales (Sales Rep Lapangan)',
      title: 'Kunjungan Offline & Check-in GPS',
      text: 'Check-in tercatat di koordinat -6.8912, 107.5982. Pemilik toko meminta tambahan 2 botol Minyak Goreng Sania untuk pengiriman besok pagi.',
      tag: 'Field Visit',
      time: '35 menit yang lalu',
      theme: 'peach', // Peach tint matching reference
    },
  ]);

  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [filterType, setFilterType] = useState('all'); // 'all' | 'pending' | 'high_value'

  const handleSaveNote = () => {
    if (!noteText.trim()) return;
    const newNote = {
      id: Date.now(),
      author: 'Siti Supervisor',
      title: 'Catatan Supervisi Operasional',
      text: noteText,
      tag: 'Supervisi',
      time: 'Baru saja',
      theme: 'mint',
    };
    setSavedNotes([newNote, ...savedNotes]);
    setNoteText('');
  };

  const filteredOrders = orders.filter((o) => {
    if (filterType === 'pending') return o.status === 'pending';
    if (filterType === 'high_value') return Number(o.total_amount || 0) >= 100000;
    return true;
  });

  const pendingCount = orders.filter((o) => o.status === 'pending').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Tab Navigation matching reference image */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1.5rem',
          borderBottom: '1px solid #e2e8f0',
          paddingBottom: '0.1rem',
          fontSize: '0.85rem',
          fontWeight: '600',
        }}
      >
        <button
          onClick={() => setActiveTab('orders')}
          style={{
            background: 'none',
            border: 'none',
            padding: '0.5rem 0.2rem 0.75rem',
            color: activeTab === 'orders' ? '#0284c7' : '#64748b',
            borderBottom: activeTab === 'orders' ? '2.5px solid #0284c7' : '2.5px solid transparent',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.88rem',
            fontWeight: '600',
          }}
        >
          <span>Daftar Order ({orders.length})</span>
          {pendingCount > 0 && (
            <span
              style={{
                backgroundColor: '#fef3c7',
                color: '#d97706',
                fontSize: '0.7rem',
                padding: '0.1rem 0.45rem',
                borderRadius: '9999px',
                fontWeight: '700',
              }}
            >
              {pendingCount} Perlu Approval
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('notes')}
          style={{
            background: 'none',
            border: 'none',
            padding: '0.5rem 0.2rem 0.75rem',
            color: activeTab === 'notes' ? '#0284c7' : '#64748b',
            borderBottom: activeTab === 'notes' ? '2.5px solid #0284c7' : '2.5px solid transparent',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.88rem',
            fontWeight: '600',
          }}
        >
          <span>Catatan Verifikasi</span>
          <span
            style={{
              backgroundColor: '#e0f2fe',
              color: '#0284c7',
              fontSize: '0.7rem',
              padding: '0.1rem 0.45rem',
              borderRadius: '9999px',
            }}
          >
            {savedNotes.length}
          </span>
        </button>
      </div>

      {/* Input area matching the reference card */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
        }}
      >
        <textarea
          rows={3}
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="Tulis catatan persetujuan / instruksi khusus ke tim gudang..."
          style={{
            width: '100%',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '0.75rem',
            fontSize: '0.85rem',
            color: '#1e293b',
            outline: 'none',
            resize: 'vertical',
            boxSizing: 'border-box',
            fontFamily: 'inherit',
          }}
        />

        <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: '0.75rem' }}>
          <button
            onClick={handleSaveNote}
            style={{
              backgroundColor: '#0284c7', // Solid cobalt/blue button from reference
              color: '#ffffff',
              border: 'none',
              padding: '0.45rem 1.1rem',
              borderRadius: '6px',
              fontSize: '0.82rem',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              boxShadow: '0 1px 2px rgba(2, 132, 199, 0.3)',
            }}
          >
            <Send size={14} />
            Simpan Catatan
          </button>
        </div>
      </div>

      {/* Order Cards Section (Matching expandable cards from reference) */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
          <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#1e293b' }}>
            Pesanan Masuk & Verifikasi Supervisor
          </div>

          {/* Quick filter pills */}
          <div style={{ display: 'flex', gap: '0.35rem', fontSize: '0.75rem' }}>
            <button
              onClick={() => setFilterType('all')}
              style={{
                padding: '0.25rem 0.6rem',
                borderRadius: '4px',
                border: '1px solid',
                borderColor: filterType === 'all' ? '#0284c7' : '#e2e8f0',
                backgroundColor: filterType === 'all' ? '#e0f2fe' : '#ffffff',
                color: filterType === 'all' ? '#0369a1' : '#64748b',
                cursor: 'pointer',
                fontWeight: '600',
              }}
            >
              Semua ({orders.length})
            </button>
            <button
              onClick={() => setFilterType('pending')}
              style={{
                padding: '0.25rem 0.6rem',
                borderRadius: '4px',
                border: '1px solid',
                borderColor: filterType === 'pending' ? '#d97706' : '#e2e8f0',
                backgroundColor: filterType === 'pending' ? '#fef3c7' : '#ffffff',
                color: filterType === 'pending' ? '#b45309' : '#64748b',
                cursor: 'pointer',
                fontWeight: '600',
              }}
            >
              Perlu Approval ({pendingCount})
            </button>
            <button
              onClick={() => setFilterType('high_value')}
              style={{
                padding: '0.25rem 0.6rem',
                borderRadius: '4px',
                border: '1px solid',
                borderColor: filterType === 'high_value' ? '#0284c7' : '#e2e8f0',
                backgroundColor: filterType === 'high_value' ? '#f0fdf4' : '#ffffff',
                color: filterType === 'high_value' ? '#15803d' : '#64748b',
                cursor: 'pointer',
                fontWeight: '600',
              }}
            >
              ≥ Rp 100k
            </button>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              padding: '2rem',
              textAlign: 'center',
              color: '#94a3b8',
              fontSize: '0.85rem',
            }}
          >
            Tidak ada order yang membutuhkan tindakan saat ini.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {filteredOrders.map((ord) => {
              const isPending = ord.status === 'pending';
              const isHighValue = Number(ord.total_amount || 0) >= 100000;
              const isExpanded = expandedOrderId === ord.id;
              const formattedDate = ord.created_at
                ? new Date(ord.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
                : '-';

              // Card theme styling matching the reference pastel cards
              const cardBg = isPending ? '#fffdf7' : '#f8fafc';
              const cardBorder = isPending ? '#fed7aa' : '#e2e8f0';

              return (
                <div
                  key={ord.id}
                  style={{
                    backgroundColor: cardBg,
                    border: `1px solid ${cardBorder}`,
                    borderRadius: '12px',
                    padding: '1.1rem 1.25rem',
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {/* Top Bar of Card */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: '700',
                          padding: '0.15rem 0.5rem',
                          borderRadius: '4px',
                          backgroundColor: isPending ? '#fef3c7' : '#dcfce7',
                          color: isPending ? '#b45309' : '#15803d',
                          textTransform: 'uppercase',
                        }}
                      >
                        {isPending ? 'Perlu Approval' : 'Confirmed'}
                      </span>

                      {isHighValue && (
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: '700',
                            backgroundColor: '#fee2e2',
                            color: '#b91c1c',
                            padding: '0.15rem 0.45rem',
                            borderRadius: '4px',
                          }}
                        >
                          High Value
                        </span>
                      )}

                      <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        ID: <code style={{ color: '#0f172a', fontWeight: '600' }}>{ord.id}</code>
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                        {formattedDate}
                      </span>
                      <button
                        onClick={() => setExpandedOrderId(isExpanded ? null : ord.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#64748b',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          padding: '0.2rem',
                        }}
                      >
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <div style={{ fontWeight: '700', fontSize: '0.95rem', color: '#0f172a' }}>
                        Outlet: Toko Berkah Jaya
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                        Channel: <strong>Field Visit</strong> • Sales Rep: <strong>Budi Sales</strong> • Items: <strong>{ord.items ? ord.items.length : 1} SKU</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '600' }}>
                          Nilai Transaksi
                        </div>
                        <div style={{ fontSize: '1.25rem', fontWeight: '800', color: isHighValue ? '#0284c7' : '#059669' }}>
                          {formatCurrency(ord.total_amount)}
                        </div>
                      </div>

                      {isPending && (
                        <button
                          onClick={() => onApprove(ord.id)}
                          disabled={approvingId === ord.id}
                          style={{
                            backgroundColor: '#15803d', // Solid green from reference
                            color: '#ffffff',
                            border: 'none',
                            padding: '0.5rem 1rem',
                            borderRadius: '6px',
                            fontWeight: '700',
                            fontSize: '0.82rem',
                            cursor: approvingId === ord.id ? 'not-allowed' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            boxShadow: '0 2px 4px rgba(21, 128, 61, 0.25)',
                          }}
                        >
                          <Check size={16} strokeWidth={2.5} />
                          {approvingId === ord.id ? 'Memproses...' : 'Approve Order'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Collapsible item breakdown */}
                  {isExpanded && ord.items && (
                    <div
                      style={{
                        marginTop: '0.85rem',
                        paddingTop: '0.85rem',
                        borderTop: '1px solid #e2e8f0',
                        fontSize: '0.8rem',
                      }}
                    >
                      <div style={{ fontWeight: '600', color: '#334155', marginBottom: '0.4rem' }}>
                        Rincian Item & Snapshot Harga:
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                        {ord.items.map((it, idx) => (
                          <div
                            key={idx}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              backgroundColor: '#ffffff',
                              padding: '0.4rem 0.6rem',
                              borderRadius: '6px',
                              border: '1px solid #f1f5f9',
                            }}
                          >
                            <span style={{ color: '#0f172a' }}>
                              • {it.product_name || it.product_id} (x{it.qty})
                            </span>
                            <span style={{ fontWeight: '600', color: '#059669' }}>
                              {formatCurrency(it.subtotal || it.qty * it.price_at_order)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Notes Section (Matching bottom cards from reference image) */}
      <div style={{ marginTop: '0.5rem' }}>
        <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#1e293b', marginBottom: '0.85rem' }}>
          Recent Notes Lapangan
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {savedNotes.map((note) => {
            const isMint = note.theme === 'mint';
            const bg = isMint ? '#ecfdf5' : '#fff7ed';
            const border = isMint ? '#a7f3d0' : '#fed7aa';

            return (
              <div
                key={note.id}
                style={{
                  backgroundColor: bg,
                  border: `1px solid ${border}`,
                  borderRadius: '10px',
                  padding: '1rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: '#64748b' }}>
                    <FileText size={14} color="#0284c7" />
                    <span style={{ fontWeight: '600', color: '#1e293b' }}>{note.author}</span>
                    <span>• {note.time}</span>
                  </div>

                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: '600',
                      backgroundColor: '#ffffff',
                      padding: '0.1rem 0.45rem',
                      borderRadius: '4px',
                      color: '#475569',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    {note.tag}
                  </span>
                </div>

                <div style={{ fontWeight: '700', fontSize: '0.88rem', color: '#0f172a', marginBottom: '0.25rem' }}>
                  {note.title}
                </div>
                <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: '1.4' }}>
                  {note.text}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
