import React from 'react';
import {
  DollarSign,
  ChevronRight,
  TrendingUp,
  PackageCheck,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function RightMetricsColumn({
  reports = [],
  orders = [],
  onSelectNav,
  onRefresh,
}) {
  const totalRevenue = reports.reduce((acc, r) => acc + Number(r.total_revenue || 0), 0);
  const totalOrders = reports.reduce((acc, r) => acc + Number(r.total_orders || 0), 0);

  // Find recent high value order
  const highValueOrders = orders.filter((o) => Number(o.total_amount || 0) >= 100000);
  const recentHighValue = highValueOrders[0] || orders[0] || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#0f172a', marginBottom: '0.2rem' }}>
        Statistik Performa & Antrean
      </div>

      {/* Card 1: Omset per Wilayah */}
      <div
        onClick={() => onSelectNav && onSelectNav('reports')}
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          cursor: 'pointer',
          transition: 'all 0.15s ease',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                backgroundColor: '#eff6ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <DollarSign size={17} color="#0284c7" />
            </div>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '500' }}>
                Omset Real-Time (Bulan Ini)
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.2rem' }}>
                <span style={{ fontSize: '1.15rem', fontWeight: '700', color: '#0f172a' }}>
                  {formatCurrency(totalRevenue)}
                </span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: '700',
                    color: '#0284c7',
                    backgroundColor: '#e0f2fe',
                    padding: '0.1rem 0.4rem',
                    borderRadius: '4px',
                  }}
                >
                  Target Capai
                </span>
              </div>
            </div>
          </div>
          <ChevronRight size={18} color="#94a3b8" />
        </div>
      </div>

      {/* Card 2: Order Bernilai Besar Terkini */}
      <div
        onClick={() => onSelectNav && onSelectNav('orders')}
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          cursor: 'pointer',
          transition: 'all 0.15s ease',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                backgroundColor: '#fef3c7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <TrendingUp size={17} color="#d97706" />
            </div>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '500' }}>
                Order Prioritas Terakhir
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.2rem' }}>
                <span style={{ fontSize: '1.15rem', fontWeight: '700', color: '#0f172a' }}>
                  {recentHighValue ? formatCurrency(recentHighValue.total_amount) : 'Rp 375.000'}
                </span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: '700',
                    color: '#dc2626',
                    backgroundColor: '#fee2e2',
                    padding: '0.1rem 0.4rem',
                    borderRadius: '4px',
                  }}
                >
                  Prioritas
                </span>
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
                Outlet: Toko Berkah Jaya
              </div>
            </div>
          </div>
          <ChevronRight size={18} color="#94a3b8" />
        </div>
      </div>

      {/* Card 3: Store Visit Coverage */}
      <div
        onClick={() => onSelectNav && onSelectNav('territory')}
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          cursor: 'pointer',
          transition: 'all 0.15s ease',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                backgroundColor: '#ecfdf5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <PackageCheck size={17} color="#059669" />
            </div>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '500' }}>
                Store Visit Coverage (SFA)
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.2rem' }}>
                <span style={{ fontSize: '1.15rem', fontWeight: '700', color: '#0f172a' }}>
                  100%
                </span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: '700',
                    color: '#059669',
                    backgroundColor: '#d1fae5',
                    padding: '0.1rem 0.4rem',
                    borderRadius: '4px',
                  }}
                >
                  +15.2%
                </span>
              </div>
              <div style={{ fontSize: '0.75rem', color: '#0284c7', fontWeight: '600', marginTop: '0.25rem' }}>
                Wilayah Bandung Timur & Barat
              </div>
            </div>
          </div>
          <ChevronRight size={18} color="#94a3b8" />
        </div>
      </div>

      {/* Card 4: Completed Orders */}
      <div
        onClick={() => onSelectNav && onSelectNav('orders')}
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          cursor: 'pointer',
          transition: 'all 0.15s ease',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                backgroundColor: '#f3e8ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <CheckCircle2 size={17} color="#7c3aed" />
            </div>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '500' }}>
                Total Order Terkonfirmasi
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.2rem' }}>
                <span style={{ fontSize: '1.15rem', fontWeight: '700', color: '#0f172a' }}>
                  {totalOrders} Order
                </span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: '700',
                    color: '#059669',
                    backgroundColor: '#d1fae5',
                    padding: '0.1rem 0.4rem',
                    borderRadius: '4px',
                  }}
                >
                  +1.5%
                </span>
              </div>
            </div>
          </div>
          <ChevronRight size={18} color="#94a3b8" />
        </div>
      </div>

      {/* Card 5: Architecture / Integration status */}
      <div
        onClick={() => onRefresh && onRefresh()}
        title="Klik untuk Refresh Sinkronisasi"
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          cursor: 'pointer',
          transition: 'all 0.15s ease',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                backgroundColor: '#f1f5f9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Layers size={17} color="#0284c7" />
            </div>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '500' }}>
                Konektivitas Transaksional
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: '700', color: '#0f172a', marginTop: '0.15rem' }}>
                MongoDB Read-Model & Postgres
              </div>
            </div>
          </div>
          <ChevronRight size={18} color="#94a3b8" />
        </div>
      </div>
    </div>
  );
}
