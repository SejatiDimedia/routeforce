import React from 'react';
import { Warehouse, CheckCircle2, ShieldCheck, RefreshCw } from 'lucide-react';

export default function WarehouseView() {
  const stockItems = [
    {
      sku: 'SKU-MGO-2L',
      name: 'Minyak Goreng Sania 2L',
      category: 'Groceries',
      totalStock: 120,
      reservedStock: 44,
      availableStock: 76,
      unit: 'bottles',
    },
    {
      sku: 'SKU-BRS-5K',
      name: 'Beras Ramos Premium 5kg',
      category: 'Groceries',
      totalStock: 80,
      reservedStock: 5,
      availableStock: 75,
      unit: 'sacks',
    },
    {
      sku: 'SKU-GLA-1K',
      name: 'Gula Pasir Gulaku 1kg',
      category: 'Groceries',
      totalStock: 150,
      reservedStock: 0,
      availableStock: 150,
      unit: 'packs',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Integration Status Card */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '8px',
              backgroundColor: '#ecfdf5',
              color: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Warehouse size={22} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: '#0f172a' }}>
              East Bandung Central Warehouse
            </h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
              Integrated logistics distribution center for Greater Bandung area
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#ecfdf5',
              color: '#059669',
              padding: '0.3rem 0.65rem',
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: '700',
              border: '1px solid #a7f3d0',
            }}
          >
            <ShieldCheck size={14} />
            <span>Reservation Timeout: 30 Mins</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#eff6ff',
              color: '#0284c7',
              padding: '0.3rem 0.65rem',
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: '700',
              border: '1px solid #bfdbfe',
            }}
          >
            <RefreshCw size={13} />
            <span>Automated Logistics Sync</span>
          </div>
        </div>
      </div>

      {/* Stock Table */}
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
            backgroundColor: '#fafbfc',
          }}
        >
          <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '700', color: '#0f172a' }}>
            Warehouse Physical Stock & Reserved Allocation Position
          </h4>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '0.85rem 1.25rem' }}>Product SKU</th>
                <th style={{ padding: '0.85rem 1.25rem' }}>Item Name</th>
                <th style={{ padding: '0.85rem 1.25rem', textAlign: 'center' }}>Total Stock</th>
                <th style={{ padding: '0.85rem 1.25rem', textAlign: 'center' }}>Reserved Stock</th>
                <th style={{ padding: '0.85rem 1.25rem', textAlign: 'center' }}>Available Stock</th>
                <th style={{ padding: '0.85rem 1.25rem', textAlign: 'right' }}>Availability Status</th>
              </tr>
            </thead>
            <tbody>
              {stockItems.map((item) => (
                <tr key={item.sku} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '1rem 1.25rem', fontFamily: 'monospace', fontWeight: '700', color: '#0284c7' }}>
                    {item.sku}
                  </td>
                  <td style={{ padding: '1rem 1.25rem' }}>
                    <div style={{ fontWeight: '700', color: '#0f172a' }}>{item.name}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Category: {item.category}</div>
                  </td>
                  <td style={{ padding: '1rem 1.25rem', textAlign: 'center', fontWeight: '700', color: '#0f172a' }}>
                    {item.totalStock} {item.unit}
                  </td>
                  <td style={{ padding: '1rem 1.25rem', textAlign: 'center', fontWeight: '700', color: '#d97706' }}>
                    {item.reservedStock} {item.unit}
                  </td>
                  <td style={{ padding: '1rem 1.25rem', textAlign: 'center', fontWeight: '800', color: '#059669' }}>
                    {item.availableStock} {item.unit}
                  </td>
                  <td style={{ padding: '1rem 1.25rem', textAlign: 'right' }}>
                    <span
                      style={{
                        padding: '0.2rem 0.55rem',
                        borderRadius: '9999px',
                        backgroundColor: '#ecfdf5',
                        color: '#059669',
                        fontWeight: '700',
                        fontSize: '0.75rem',
                        whiteSpace: 'nowrap',
                        border: '1px solid #a7f3d0',
                      }}
                    >
                      ● In Stock
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
