import React from 'react';
import {
  DollarSign,
  ChevronRight,
  TrendingUp,
  PackageCheck,
  CheckCircle2,
  Layers,
  Clock,
  Plus,
} from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function RightMetricsColumn({ reports = [], orders = [] }) {
  const totalRevenue = reports.reduce((acc, r) => acc + Number(r.total_revenue || 0), 0);
  const totalOrders = reports.reduce((acc, r) => acc + Number(r.total_orders || 0), 0);

  // Find recent high value order
  const highValueOrders = orders.filter((o) => Number(o.total_amount || 0) >= 100000);
  const recentHighValue = highValueOrders[0] || orders[0] || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#1e293b', marginBottom: '0.2rem' }}>
        Statistik Performa & Antrean
      </div>

      {/* Card 1: Omset per Wilayah */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: '#eff6ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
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
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: '#fef3c7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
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

      {/* Card 3: Active Sales Sequences */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: '#ecfdf5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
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
              <div
                style={{
                  fontSize: '0.78rem',
                  color: '#0284c7',
                  fontWeight: '600',
                  marginTop: '0.35rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.2rem',
                  cursor: 'pointer',
                }}
              >
                <Plus size={13} />
                <span>Lihat Jadwal Rute Hari Ini</span>
              </div>
            </div>
          </div>
          <ChevronRight size={18} color="#94a3b8" />
        </div>
      </div>

      {/* Card 4: Completed Orders */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: '#f3e8ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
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
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1rem',
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: '#f1f5f9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Layers size={17} color="#0284c7" />
            </div>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '500' }}>
                Konektivitas Transaksional
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: '700', color: '#1e293b', marginTop: '0.15rem' }}>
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
