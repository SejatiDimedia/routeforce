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
      color: '#059669',
      bg: '#ecfdf5',
    },
    {
      title: 'Total Transaksi Order',
      value: summary.totalOrders.toLocaleString('id-ID'),
      subtext: 'Akumulasi seluruh territory',
      icon: ShoppingCart,
      color: '#0284c7',
      bg: '#e0f2fe',
    },
    {
      title: 'Store Coverage Kunjungan',
      value: `${summary.coveragePercentage}%`,
      subtext: `${summary.visitedStores} dari ${summary.totalStores} toko dikunjungi`,
      icon: Store,
      color: '#7c3aed',
      bg: '#f5f3ff',
    },
    {
      title: 'Persetujuan Tertunda (Pending)',
      value: summary.pendingOrdersCount.toString(),
      subtext: summary.highValuePendingCount > 0
        ? `${summary.highValuePendingCount} order bernilai besar (≥ Rp 100k)`
        : 'Semua order dalam batas normal',
      icon: AlertCircle,
      color: summary.pendingOrdersCount > 0 ? '#d97706' : '#64748b',
      bg: summary.pendingOrdersCount > 0 ? '#fef3c7' : '#f1f5f9',
      clickable: summary.pendingOrdersCount > 0,
      onClick: onFilterPending,
    },
  ];

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '1.25rem',
        marginBottom: '1.5rem',
      }}
    >
      {cards.map((card, idx) => {
        const Icon = card.icon;
        return (
          <div
            key={idx}
            onClick={card.clickable ? card.onClick : undefined}
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '1.25rem',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '1rem',
              cursor: card.clickable ? 'pointer' : 'default',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
            }}
          >
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                backgroundColor: card.bg,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Icon size={20} color={card.color} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '500', marginBottom: '0.25rem' }}>
                {card.title}
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: '700', color: '#0f172a', letterSpacing: '-0.02em' }}>
                {card.value}
              </div>
              <div style={{ fontSize: '0.75rem', color: card.clickable ? '#d97706' : '#64748b', marginTop: '0.35rem' }}>
                {card.subtext}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
