import React from 'react';
import { Award } from 'lucide-react';
import { formatCurrency, aggregateTopProducts } from '../services/dashboardLogic.js';

export default function TopProductsWidget({ reports = [] }) {
  const topProducts = aggregateTopProducts(reports);
  const totalTopRevenue = topProducts.reduce((sum, p) => sum + p.revenue, 0);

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
            Grafik & Peringkat Produk Terlaris (Top Selling Products)
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            Agregasi kuantitas terjual dan kontribusi omset per SKU dari seluruh wilayah
          </p>
        </div>
        <div
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '8px',
            backgroundColor: '#fef3c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Award size={18} color="#d97706" />
        </div>
      </div>

      {topProducts.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '1.75rem', color: '#64748b', fontSize: '0.85rem' }}>
          Belum ada produk yang terjual pada periode ini.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {topProducts.map((prod, idx) => {
            const sharePct = totalTopRevenue > 0
              ? Math.round((prod.revenue / totalTopRevenue) * 100)
              : 0;

            const rankBg = idx === 0 ? '#f59e0b' : idx === 1 ? '#64748b' : '#94a3b8';

            return (
              <div
                key={prod.product_id || idx}
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '1rem 1.15rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                }}
              >
                <div
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '50%',
                    backgroundColor: rankBg,
                    color: '#ffffff',
                    fontWeight: '700',
                    fontSize: '0.82rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {idx + 1}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <span style={{ fontWeight: '600', color: '#0f172a', fontSize: '0.92rem' }}>
                      {prod.product_name}
                    </span>
                    <span style={{ fontWeight: '700', color: '#059669', fontSize: '0.92rem' }}>
                      {formatCurrency(prod.revenue)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: '#64748b', marginBottom: '0.45rem' }}>
                    <span>Volume Terjual: <strong style={{ color: '#1e293b' }}>{prod.total_qty.toLocaleString('id-ID')} unit</strong></span>
                    <span>Pangsa Omset: <strong style={{ color: '#1e293b' }}>{sharePct}%</strong></span>
                  </div>

                  <div style={{ width: '100%', height: '7px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${sharePct}%`,
                        height: '100%',
                        backgroundColor: '#0284c7',
                        borderRadius: '4px',
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
