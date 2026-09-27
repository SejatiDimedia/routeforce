import React from 'react';
import { Store, MapPin, CheckCircle, Clock } from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function StoreDirectoryView({ stores = [] }) {
  // Map stores from backend or fallback to seeded defaults
  const displayStores = stores.length > 0 ? stores.map((st) => {
    const isVisited = st.visited_today != null
      ? Boolean(st.visited_today)
      : (st.VisitedToday != null ? Boolean(st.VisitedToday) : (st.status === 'visited'));

    return {
      id: st.id || st.ID,
      name: st.name || st.Name,
      address: st.address || st.Address,
      territory: st.territory_name || ((st.territory_id || st.TerritoryID) === 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'
        ? 'East Bandung Territory'
        : 'West Bandung Territory'),
      salesRep: st.sales_rep_name || ((st.assigned_sales_rep_id || st.AssignedSalesRepID) === 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22'
        ? 'Budi Sales'
        : ((st.assigned_sales_rep_id || st.AssignedSalesRepID) === 'b4eebc99-9c0b-4ef8-bb6d-6bb9bd380a26'
        ? 'Agus Sales Barat'
        : 'Unassigned')),
      creditLimit: st.credit_limit != null ? st.credit_limit : (st.CreditLimit || 0),
      coords: st.latitude && st.longitude ? `${st.latitude}, ${st.longitude}` : (st.coords || '-'),
      status: isVisited ? 'visited' : 'scheduled',
      lastVisitedAt: st.last_visited_at || st.LastVisitedAt || null,
    };
  }) : [
    {
      id: 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33',
      name: 'Toko Berkah Jaya',
      address: 'Jl. Sukajadi No. 12, Bandung',
      territory: 'East Bandung Territory',
      salesRep: 'Budi Sales',
      creditLimit: 50000000,
      coords: '-6.8912, 107.5982',
      status: 'visited',
      lastVisitedAt: '2026-09-26T14:55:20.116Z',
    },
    {
      id: 'c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a35',
      name: 'Toko Sinar Jaya',
      address: 'Jl. Antapani No. 45, Bandung',
      territory: 'East Bandung Territory',
      salesRep: 'Budi Sales',
      creditLimit: 40000000,
      coords: '-6.9147, 107.6543',
      status: 'scheduled',
      lastVisitedAt: null,
    },
    {
      id: 'c3eebc99-9c0b-4ef8-bb6d-6bb9bd380a36',
      name: 'Toko Sumber Rejeki',
      address: 'Jl. A. Yani No. 120, Bandung',
      territory: 'East Bandung Territory',
      salesRep: 'Budi Sales',
      creditLimit: 25000000,
      coords: '-6.9175, 107.6321',
      status: 'scheduled',
      lastVisitedAt: null,
    },
    {
      id: 'c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a34',
      name: 'Toko Mandiri Sejahtera',
      address: 'Jl. Raya Cimahi No. 88, Cimahi',
      territory: 'West Bandung Territory',
      salesRep: 'Agus Sales Barat',
      creditLimit: 35000000,
      coords: '-6.8821, 107.5432',
      status: 'visited',
      lastVisitedAt: '2026-09-26T14:20:02.5Z',
    },
  ];

  return (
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
            Outlet Directory & Sales Rep Visit Schedule
          </h3>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
            Store master data, credit limit assignments, and field GPS check-in verification status
          </p>
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase' }}>
              <th style={{ padding: '0.85rem 1.25rem' }}>Store / Outlet Name</th>
              <th style={{ padding: '0.85rem 1.25rem' }}>Territory</th>
              <th style={{ padding: '0.85rem 1.25rem' }}>Assigned Sales Rep</th>
              <th style={{ padding: '0.85rem 1.25rem' }}>Credit Limit</th>
              <th style={{ padding: '0.85rem 1.25rem' }}>GPS Coordinates</th>
              <th style={{ padding: '0.85rem 1.25rem', textAlign: 'right' }}>Visit Status</th>
            </tr>
          </thead>
          <tbody>
            {displayStores.map((st) => (
              <tr key={st.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '1rem 1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '6px',
                        backgroundColor: '#eff6ff',
                        color: '#0284c7',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Store size={16} />
                    </div>
                    <div>
                      <div style={{ fontWeight: '700', color: '#0f172a' }}>{st.name}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{st.address}</div>
                    </div>
                  </div>
                </td>
                <td style={{ padding: '1rem 1.25rem', color: '#334155', fontWeight: '500' }}>
                  {st.territory}
                </td>
                <td style={{ padding: '1rem 1.25rem', color: '#0f172a', fontWeight: '600' }}>
                  {st.salesRep}
                </td>
                <td style={{ padding: '1rem 1.25rem', fontWeight: '700', color: '#059669' }}>
                  {formatCurrency(st.creditLimit)}
                </td>
                <td style={{ padding: '1rem 1.25rem', fontFamily: 'monospace', fontSize: '0.8rem', color: '#64748b' }}>
                  {st.coords}
                </td>
                <td style={{ padding: '1rem 1.25rem', textAlign: 'right' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      fontSize: '0.75rem',
                      fontWeight: '700',
                      padding: '0.2rem 0.55rem',
                      borderRadius: '9999px',
                      whiteSpace: 'nowrap',
                      backgroundColor: st.status === 'visited' ? '#ecfdf5' : '#fef3c7',
                      color: st.status === 'visited' ? '#059669' : '#d97706',
                      border: `1px solid ${st.status === 'visited' ? '#a7f3d0' : '#fde68a'}`,
                    }}
                  >
                    {st.status === 'visited' ? <CheckCircle size={12} style={{ flexShrink: 0 }} /> : <Clock size={12} style={{ flexShrink: 0 }} />}
                    <span style={{ whiteSpace: 'nowrap' }}>{st.status === 'visited' ? 'Visited' : 'Scheduled'}</span>
                  </span>
                  {st.lastVisitedAt && (
                    <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.25rem' }}>
                      At {new Date(st.lastVisitedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
