import React from 'react';
import { MapPin, TrendingUp, Users, Calendar } from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function TerritoryComparison({ reports = [] }) {
  if (!reports || reports.length === 0) {
    return (
      <div style={{
        backgroundColor: '#1e293b',
        border: '1px solid #334155',
        borderRadius: '10px',
        padding: '2rem',
        textAlign: 'center',
        color: '#94a3b8',
      }}>
        Belum ada data laporan wilayah untuk periode ini.
      </div>
    );
  }

  // Calculate highest revenue for relative bar scaling
  const maxRevenue = Math.max(...reports.map((r) => Number(r.total_revenue || 0)), 1);

  return (
    <div style={{
      backgroundColor: '#1e293b',
      border: '1px solid #334155',
      borderRadius: '10px',
      padding: '1.5rem',
      marginBottom: '1.75rem',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700', color: '#f8fafc' }}>
            Performa Penjualan Antar Wilayah (MongoDB Read-Model)
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#94a3b8' }}>
            Perbandingan omset, total order, dan coverage outlet antar teritori sales
          </p>
        </div>
        <div style={{
          fontSize: '0.72rem',
          color: '#38bdf8',
          backgroundColor: 'rgba(56, 189, 248, 0.1)',
          padding: '0.3rem 0.6rem',
          borderRadius: '6px',
          border: '1px solid rgba(56, 189, 248, 0.2)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.3rem',
        }}>
          <Calendar size={12} />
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
                backgroundColor: '#0f172a',
                border: '1px solid #334155',
                borderRadius: '8px',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <div style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '6px',
                    backgroundColor: '#1e293b',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <MapPin size={16} color="#38bdf8" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '600', color: '#f8fafc' }}>
                      {rep.territory_name || 'Wilayah ' + rep.territory_id.substring(0, 8)}
                    </h3>
                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                      ID: {rep.territory_id}
                    </span>
                  </div>
                </div>

                <span style={{
                  fontSize: '0.75rem',
                  fontWeight: '600',
                  color: rev > 0 ? '#10b981' : '#64748b',
                  backgroundColor: rev > 0 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(100, 116, 139, 0.1)',
                  padding: '0.2rem 0.5rem',
                  borderRadius: '4px',
                }}>
                  {rep.total_orders} Orders
                </span>
              </div>

              {/* Revenue Meter */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.35rem' }}>
                  <span style={{ color: '#94a3b8' }}>Omset Teritori:</span>
                  <span style={{ fontWeight: '700', color: '#f8fafc' }}>{formatCurrency(rev)}</span>
                </div>
                <div style={{ width: '100%', height: '8px', backgroundColor: '#334155', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{
                    width: `${revPct}%`,
                    height: '100%',
                    backgroundColor: rev > 0 ? '#10b981' : '#64748b',
                    borderRadius: '4px',
                    transition: 'width 0.3s ease',
                  }} />
                </div>
              </div>

              {/* Store Coverage Meter */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.35rem' }}>
                  <span style={{ color: '#94a3b8' }}>Store Visit Coverage:</span>
                  <span style={{ fontWeight: '600', color: cov.coverage_percentage >= 80 ? '#10b981' : '#f59e0b' }}>
                    {cov.coverage_percentage}% ({cov.visited_stores}/{cov.total_stores} toko)
                  </span>
                </div>
                <div style={{ width: '100%', height: '8px', backgroundColor: '#334155', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{
                    width: `${cov.coverage_percentage}%`,
                    height: '100%',
                    backgroundColor: cov.coverage_percentage >= 80 ? '#38bdf8' : '#f59e0b',
                    borderRadius: '4px',
                    transition: 'width 0.3s ease',
                  }} />
                </div>
              </div>

              <div style={{
                borderTop: '1px solid #1e293b',
                paddingTop: '0.75rem',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.72rem',
                color: '#64748b',
              }}>
                <span>Sinkronisasi Terakhir:</span>
                <span>{formattedGenAt}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
