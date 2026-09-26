import React from 'react';
import { DollarSign, ShoppingCart, Store, AlertCircle } from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function KPISummary({ summary, onFilterPending }) {
  const cards = [
    {
      title: 'Total Omset Penjualan',
      value: formatCurrency(summary.totalRevenue),
      subtext: `Dari total ${summary.totalOrders} pesanan selesai`,
      icon: DollarSign,
      color: '#10b981',
      bg: 'rgba(16, 185, 129, 0.1)',
    },
    {
      title: 'Total Transaksi Order',
      value: summary.totalOrders.toLocaleString('id-ID'),
      subtext: 'Akumulasi seluruh territory',
      icon: ShoppingCart,
      color: '#3b82f6',
      bg: 'rgba(59, 130, 246, 0.1)',
    },
    {
      title: 'Store Coverage Kunjungan',
      value: `${summary.coveragePercentage}%`,
      subtext: `${summary.visitedStores} dari ${summary.totalStores} toko dikunjungi`,
      icon: Store,
      color: '#8b5cf6',
      bg: 'rgba(139, 92, 246, 0.1)',
    },
    {
      title: 'Persetujuan Tertunda (Pending)',
      value: summary.pendingOrdersCount.toString(),
      subtext: summary.highValuePendingCount > 0
        ? `${summary.highValuePendingCount} order bernilai besar (≥ Rp 100k)`
        : 'Semua order dalam batas normal',
      icon: AlertCircle,
      color: summary.pendingOrdersCount > 0 ? '#f59e0b' : '#64748b',
      bg: summary.pendingOrdersCount > 0 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(100, 116, 139, 0.1)',
      clickable: summary.pendingOrdersCount > 0,
      onClick: onFilterPending,
    },
  ];

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
      gap: '1.25rem',
      marginBottom: '1.75rem',
    }}>
      {cards.map((card, idx) => {
        const Icon = card.icon;
        return (
          <div
            key={idx}
            onClick={card.clickable ? card.onClick : undefined}
            style={{
              backgroundColor: '#1e293b',
              border: '1px solid #334155',
              borderRadius: '10px',
              padding: '1.25rem',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '1rem',
              cursor: card.clickable ? 'pointer' : 'default',
              transition: 'transform 0.15s ease, border-color 0.15s ease',
              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.05)',
            }}
          >
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '10px',
              backgroundColor: card.bg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              <Icon size={22} color={card.color} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: '500', marginBottom: '0.25rem' }}>
                {card.title}
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: '700', color: '#f8fafc', letterSpacing: '-0.02em' }}>
                {card.value}
              </div>
              <div style={{ fontSize: '0.75rem', color: card.clickable ? '#f59e0b' : '#64748b', marginTop: '0.35rem' }}>
                {card.subtext} {card.clickable && '👉'}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
