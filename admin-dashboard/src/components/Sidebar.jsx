import React from 'react';
import {
  MapPin,
  ShoppingBag,
  Package,
  BarChart2,
} from 'lucide-react';

export default function Sidebar({ activeNav = 'orders', onSelectNav, pendingCount = 0 }) {
  const navItems = [
    { id: 'orders', label: 'Persetujuan Order', icon: ShoppingBag, badge: pendingCount > 0 ? pendingCount : null },
    { id: 'reports', label: 'Laporan Penjualan (MongoDB)', icon: BarChart2 },
    { id: 'territory', label: 'Wilayah & Coverage', icon: MapPin },
    { id: 'inventory', label: 'Gudang & Stok', icon: Package },
  ];

  return (
    <aside
      style={{
        width: '64px',
        backgroundColor: '#ffffff',
        borderRight: '1px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '1.25rem 0',
        flexShrink: 0,
        height: 'calc(100vh - 62px)',
        position: 'sticky',
        top: '62px',
        zIndex: 30,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', width: '100%', alignItems: 'center' }}>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectNav && onSelectNav(item.id)}
              title={item.label}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: isActive ? '#eff6ff' : 'transparent',
                color: isActive ? '#0284c7' : '#64748b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                position: 'relative',
                transition: 'all 0.15s ease',
              }}
            >
              <Icon size={21} strokeWidth={isActive ? 2.4 : 1.8} />
              {item.badge && (
                <span
                  style={{
                    position: 'absolute',
                    top: '5px',
                    right: '5px',
                    minWidth: '15px',
                    height: '15px',
                    borderRadius: '9999px',
                    backgroundColor: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.62rem',
                    fontWeight: '700',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1.5px solid #ffffff',
                    padding: '0 2px',
                  }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
