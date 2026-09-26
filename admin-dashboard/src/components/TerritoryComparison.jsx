import React from 'react';
import { MapPin, Calendar } from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function TerritoryComparison({ reports = [] }) {
  if (!reports || reports.length === 0) {
    return (
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          padding: '2rem',
          textAlign: 'center',
          color: '#64748b',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
        }}
      >
        Belum ada data laporan wilayah untuk periode ini.
      </div>
    );
  }

  // Calculate highest revenue for relative bar scaling
  const maxRevenue = Math.max(...reports.map((r) => Number(r.total_revenue || 0)), 1);

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '14px',
        padding: '1.5rem',
        marginBottom: '1.5rem',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700', color: '#0f172a' }}>
            Performa Penjualan Antar Wilayah (MongoDB Read-Model)
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            Perbandingan omset, total order, dan coverage outlet antar teritori sales
          </p>
        </div>
        <div
          style={{
            fontSize: '0.74rem',
            color: '#0284c7',
            backgroundColor: '#eff6ff',
            padding: '0.3rem 0.65rem',
            borderRadius: '6px',
            border: '1px solid #bfdbfe',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontWeight: '600',
          }}
        >
          <Calendar size={13} />
          Agregasi Otomatis MongoDB
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
        {reports.map((rep) => {
          const rev = Number(rep.total_revenue || 0);
          const revPct = Math.round((rev / maxRevenue) * 100);
          const cov = rep.store_coverage || { total_stores: 0, visited_stores: 0, coverage_percentage: 0 };
          const formattedGenAt = rep.generated_at
            ? new Date(rep.generated_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
            : '-';

          return (
            <div
              key={rep.territory_id || rep.id}
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <div
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '8px',
                      backgroundColor: '#e0f2fe',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <MapPin size={17} color="#0284c7" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '600', color: '#0f172a' }}>
                      {rep.territory_name || 'Wilayah ' + rep.territory_id.substring(0, 8)}
                    </h3>
                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                      ID: {rep.territory_id}
                    </span>
                  </div>
                </div>

                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: '700',
                    color: rev > 0 ? '#059669' : '#64748b',
                    backgroundColor: rev > 0 ? '#ecfdf5' : '#f1f5f9',
                    padding: '0.2rem 0.55rem',
                    borderRadius: '6px',
                    border: rev > 0 ? '1px solid #a7f3d0' : '1px solid #e2e8f0',
                  }}
                >
                  {rep.total_orders} Orders
                </span>
              </div>

              {/* Revenue Meter */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.35rem' }}>
                  <span style={{ color: '#64748b' }}>Omset Teritori:</span>
                  <span style={{ fontWeight: '700', color: '#0f172a' }}>{formatCurrency(rev)}</span>
                </div>
                <div style={{ width: '100%', height: '8px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${revPct}%`,
                      height: '100%',
                      backgroundColor: rev > 0 ? '#059669' : '#94a3b8',
                      borderRadius: '4px',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
              </div>

              {/* Store Coverage Meter */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.35rem' }}>
                  <span style={{ color: '#64748b' }}>Store Visit Coverage:</span>
                  <span style={{ fontWeight: '600', color: cov.coverage_percentage >= 80 ? '#059669' : '#d97706' }}>
                    {cov.coverage_percentage}% ({cov.visited_stores}/{cov.total_stores} toko)
                  </span>
                </div>
                <div style={{ width: '100%', height: '8px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${cov.coverage_percentage}%`,
                      height: '100%',
                      backgroundColor: cov.coverage_percentage >= 80 ? '#0284c7' : '#f59e0b',
                      borderRadius: '4px',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: '0.75rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.72rem',
                  color: '#64748b',
                }}
              >
                <span>Sinkronisasi Terakhir:</span>
                <span style={{ fontWeight: '500', color: '#334155' }}>{formattedGenAt}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
