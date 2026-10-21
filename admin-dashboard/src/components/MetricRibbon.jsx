import React from 'react';
import { DollarSign, Clock, Store, Warehouse } from 'lucide-react';
import { formatCurrency, formatPercentage, formatNumber, formatTerritoryName } from '../services/dashboardLogic.js';

export default function MetricRibbon({
  summary,
  onFilterPending,
  isOwner = false,
  effectiveTerritory = 'ALL',
  territories = [],
}) {
  const isPending = (summary?.pendingOrdersCount || 0) > 0;

  const warehouseLabel = React.useMemo(() => {
    if (effectiveTerritory === 'ALL') {
      return 'Consolidated Hubs (10)';
    }
    const match = territories.find((t) => (t.id || t.ID) === effectiveTerritory);
    return match ? `${formatTerritoryName(match.name || match.Name)} Hub` : 'Bandung East Hub';
  }, [effectiveTerritory, territories]);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '1rem',
        marginBottom: '1.5rem',
      }}
    >
      {/* 1. Total Omset */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '10px',
          border: '1px solid #e2e8f0',
          padding: '1rem 1.25rem',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div
          style={{
            width: '38px',
            height: '38px',
            borderRadius: '8px',
            backgroundColor: '#eff6ff',
            color: '#0284c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <DollarSign size={19} />
        </div>
        <div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '500' }}>
            Total Sales Revenue
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.02em', marginTop: '0.1rem' }}>
            {formatCurrency(summary?.totalRevenue || 0)}
          </div>
        </div>
      </div>

      {/* 2. Order Requiring Approval */}
      <div
        onClick={isPending ? onFilterPending : undefined}
        style={{
          backgroundColor: isPending ? '#fffdf7' : '#ffffff',
          borderRadius: '10px',
          border: `1px solid ${isPending ? '#fed7aa' : '#e2e8f0'}`,
          padding: '1rem 1.25rem',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          cursor: isPending ? 'pointer' : 'default',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div
          style={{
            width: '38px',
            height: '38px',
            borderRadius: '8px',
            backgroundColor: isPending ? '#fef3c7' : '#f1f5f9',
            color: isPending ? '#d97706' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Clock size={19} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '500' }}>
            Orders Requiring Approval
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.1rem' }}>
            <span style={{ fontSize: '1.25rem', fontWeight: '800', color: isPending ? '#d97706' : '#0f172a', letterSpacing: '-0.02em' }}>
              {formatNumber(summary?.pendingOrdersCount || 0)} Orders
            </span>
            {isPending && (
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: '700',
                  color: '#b45309',
                  backgroundColor: '#fef3c7',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                }}
              >
                Review
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3. Outlet Coverage */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '10px',
          border: '1px solid #e2e8f0',
          padding: '1rem 1.25rem',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div
          style={{
            width: '38px',
            height: '38px',
            borderRadius: '8px',
            backgroundColor: '#ecfdf5',
            color: '#059669',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Store size={19} />
        </div>
        <div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '500' }}>
            Store Visit Coverage
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.1rem' }}>
            <span style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>
              {formatPercentage(summary?.coveragePercentage || 0)}
            </span>
            <span style={{ fontSize: '0.72rem', color: '#64748b', whiteSpace: 'nowrap' }}>
              ({formatNumber(summary?.visitedStores || 0)}/{formatNumber(summary?.totalStores || 0)} Stores)
            </span>
          </div>
        </div>
      </div>

      {/* 4. Warehouse & Logistics */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '10px',
          border: '1px solid #e2e8f0',
          padding: '1rem 1.25rem',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div
          style={{
            width: '38px',
            height: '38px',
            borderRadius: '8px',
            backgroundColor: '#f8fafc',
            color: '#475569',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Warehouse size={19} />
        </div>
        <div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '500' }}>
            Distribution Hub
          </div>
          <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#0f172a', marginTop: '0.15rem' }}>
            {warehouseLabel}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#059669', fontWeight: '600' }}>
            ● Active Allocation Protection (30m)
          </div>
        </div>
      </div>
    </div>
  );
}
