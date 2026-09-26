import React from 'react';
import { Award, MapPin, Calendar, TrendingUp } from 'lucide-react';
import { formatCurrency, aggregateTopProducts } from '../services/dashboardLogic.js';

export default function ReportsView({ reports = [] }) {
  const topProducts = aggregateTopProducts(reports);
  const totalTopRevenue = topProducts.reduce((sum, p) => sum + p.revenue, 0);
  const maxRevenue = Math.max(...reports.map((r) => Number(r.total_revenue || 0)), 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* 1. Top Selling Products Section */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#fafbfc',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: '#0f172a' }}>
              Peringkat Produk Terlaris (Top Selling SKU)
            </h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
              Agregasi kuantitas terjual dan kontribusi omset per SKU dari seluruh wilayah distribusi
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#fef3c7',
              color: '#d97706',
              padding: '0.25rem 0.6rem',
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: '700',
            }}
          >
            <Award size={14} />
            <span>Katalog MongoDB</span>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '0.75rem 1.25rem', width: '60px' }}>Rank</th>
                <th style={{ padding: '0.75rem 1.25rem' }}>Nama Produk</th>
                <th style={{ padding: '0.75rem 1.25rem', textAlign: 'center' }}>Volume Terjual</th>
                <th style={{ padding: '0.75rem 1.25rem', textAlign: 'right' }}>Total Omset</th>
                <th style={{ padding: '0.75rem 1.25rem', width: '220px' }}>Pangsa Kontribusi</th>
              </tr>
            </thead>
            <tbody>
              {topProducts.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                    Belum ada produk yang terjual pada periode ini.
                  </td>
                </tr>
              ) : (
                topProducts.map((prod, idx) => {
                  const sharePct = totalTopRevenue > 0
                    ? Math.round((prod.revenue / totalTopRevenue) * 100)
                    : 0;

                  return (
                    <tr key={prod.product_id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '26px',
                            height: '26px',
                            borderRadius: '50%',
                            backgroundColor: idx === 0 ? '#f59e0b' : idx === 1 ? '#64748b' : '#94a3b8',
                            color: '#ffffff',
                            fontWeight: '700',
                            fontSize: '0.78rem',
                          }}
                        >
                          {idx + 1}
                        </span>
                      </td>
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <div style={{ fontWeight: '700', color: '#0f172a' }}>{prod.product_name}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>SKU Sembako Terpilih</div>
                      </td>
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'center', fontWeight: '700', color: '#0f172a' }}>
                        {prod.total_qty.toLocaleString('id-ID')} unit
                      </td>
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'right', fontWeight: '800', color: '#059669' }}>
                        {formatCurrency(prod.revenue)}
                      </td>
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <div style={{ flex: 1, height: '7px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${sharePct}%`,
                                height: '100%',
                                backgroundColor: '#0284c7',
                                borderRadius: '4px',
                              }}
                            />
                          </div>
                          <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#475569', minWidth: '32px' }}>
                            {sharePct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Territory Comparison Section */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#fafbfc',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: '#0f172a' }}>
              Performa Penjualan Antar Wilayah (MongoDB Read-Model)
            </h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
              Perbandingan omset, total transaksi, dan Store Visit Coverage antar wilayah distribusi
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#eff6ff',
              color: '#0284c7',
              padding: '0.25rem 0.6rem',
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: '700',
            }}
          >
            <Calendar size={14} />
            <span>Agregasi Otomatis</span>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '0.75rem 1.25rem' }}>Nama Wilayah</th>
                <th style={{ padding: '0.75rem 1.25rem', textAlign: 'center' }}>Total Order</th>
                <th style={{ padding: '0.75rem 1.25rem', textAlign: 'right' }}>Realisasi Omset</th>
                <th style={{ padding: '0.75rem 1.25rem' }}>Store Coverage (Kunjungan)</th>
                <th style={{ padding: '0.75rem 1.25rem', textAlign: 'right' }}>Sinkronisasi Terakhir</th>
              </tr>
            </thead>
            <tbody>
              {reports.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                    Belum ada data laporan wilayah untuk periode ini.
                  </td>
                </tr>
              ) : (
                reports.map((rep) => {
                  const rev = Number(rep.total_revenue || 0);
                  const cov = rep.store_coverage || { total_stores: 0, visited_stores: 0, coverage_percentage: 0 };
                  const formattedGenAt = rep.generated_at
                    ? new Date(rep.generated_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
                    : '-';

                  return (
                    <tr key={rep.territory_id || rep.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <MapPin size={16} color="#0284c7" />
                          <div>
                            <div style={{ fontWeight: '700', color: '#0f172a' }}>
                              {rep.territory_name || 'Wilayah ' + rep.territory_id.substring(0, 8)}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              ID: {rep.territory_id}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'center' }}>
                        <span
                          style={{
                            padding: '0.2rem 0.55rem',
                            borderRadius: '4px',
                            backgroundColor: rev > 0 ? '#ecfdf5' : '#f1f5f9',
                            color: rev > 0 ? '#059669' : '#64748b',
                            fontWeight: '700',
                            fontSize: '0.78rem',
                          }}
                        >
                          {rep.total_orders} Orders
                        </span>
                      </td>
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'right', fontWeight: '800', color: '#0f172a' }}>
                        {formatCurrency(rev)}
                      </td>
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <div style={{ flex: 1, height: '7px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${cov.coverage_percentage}%`,
                                height: '100%',
                                backgroundColor: cov.coverage_percentage >= 80 ? '#059669' : '#d97706',
                                borderRadius: '4px',
                              }}
                            />
                          </div>
                          <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#475569' }}>
                            {cov.coverage_percentage}% ({cov.visited_stores}/{cov.total_stores})
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'right', color: '#64748b', fontSize: '0.8rem' }}>
                        {formattedGenAt}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
