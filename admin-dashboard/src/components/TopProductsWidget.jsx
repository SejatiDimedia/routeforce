import React from 'react';
import { Package, Award } from 'lucide-react';
import { formatCurrency, aggregateTopProducts } from '../services/dashboardLogic.js';

export default function TopProductsWidget({ reports = [] }) {
  const topProducts = aggregateTopProducts(reports);
  const totalTopRevenue = topProducts.reduce((sum, p) => sum + p.revenue, 0);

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
            Grafik & Peringkat Produk Terlaris (Top Selling Products)
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#94a3b8' }}>
            Agregasi kuantitas terjual dan kontribusi omset per SKU dari seluruh wilayah
          </p>
        </div>
        <div style={{
          width: '32px',
          height: '32px',
          borderRadius: '8px',
          backgroundColor: 'rgba(234, 179, 8, 0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <Award size={18} color="#eab308" />
        </div>
      </div>

      {topProducts.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b', fontSize: '0.85rem' }}>
          Belum ada produk yang terjual pada periode ini.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {topProducts.map((prod, idx) => {
            const sharePct = totalTopRevenue > 0
              ? Math.round((prod.revenue / totalTopRevenue) * 100)
              : 0;

            return (
              <div
                key={prod.product_id || idx}
                style={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '8px',
                  padding: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                }}
              >
                <div style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  backgroundColor: idx === 0 ? '#eab308' : idx === 1 ? '#94a3b8' : '#78350f',
                  color: '#fff',
                  fontWeight: '700',
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  {idx + 1}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <span style={{ fontWeight: '600', color: '#f8fafc', fontSize: '0.9rem' }}>
                      {prod.product_name}
                    </span>
                    <span style={{ fontWeight: '700', color: '#10b981', fontSize: '0.9rem' }}>
                      {formatCurrency(prod.revenue)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.4rem' }}>
                    <span>Volume Terjual: <strong>{prod.total_qty.toLocaleString('id-ID')} unit</strong></span>
                    <span>Pangsa Omset: <strong>{sharePct}%</strong></span>
                  </div>

                  <div style={{ width: '100%', height: '6px', backgroundColor: '#334155', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{
                      width: `${sharePct}%`,
                      height: '100%',
                      backgroundColor: '#3b82f6',
                      borderRadius: '3px',
                    }} />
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
