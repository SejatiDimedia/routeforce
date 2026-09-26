import React from 'react';
import {
  LayoutDashboard,
  MapPin,
  ShoppingBag,
  Package,
  BarChart2,
  FileText,
  Settings,
  Headphones,
  Sparkles,
} from 'lucide-react';

export default function Sidebar({ activeNav = 'orders', onSelectNav }) {
  const topNavItems = [
    { id: 'dashboard', label: 'Ringkasan Dashboard', icon: LayoutDashboard },
    { id: 'territory', label: 'Wilayah & Rute', icon: MapPin },
    { id: 'orders', label: 'Persetujuan Order', icon: ShoppingBag, badge: '!' },
    { id: 'inventory', label: 'Gudang & Stok', icon: Package },
    { id: 'reports', label: 'Laporan MongoDB', icon: BarChart2 },
    { id: 'notes', label: 'Catatan Lapangan', icon: FileText },
  ];

  const bottomNavItems = [
    { id: 'quick', label: 'Aksi Cepat', icon: Sparkles },
    { id: 'settings', label: 'Pengaturan', icon: Settings },
    { id: 'support', label: 'Bantuan', icon: Headphones },
  ];

  return (
    <aside
      style={{
        width: '64px',
        backgroundColor: '#ffffff',
        borderRight: '1px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '1rem 0',
        flexShrink: 0,
        height: 'calc(100vh - 65px)',
        position: 'sticky',
        top: '65px',
        zIndex: 30,
      }}
    >
      {/* Top section icons */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%', alignItems: 'center' }}>
        {topNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectNav && onSelectNav(item.id)}
              title={item.label}
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: isActive ? '#eff6ff' : 'transparent',
                color: isActive ? '#2563eb' : '#64748b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                position: 'relative',
                transition: 'all 0.15s ease',
              }}
            >
              <Icon size={20} strokeWidth={isActive ? 2.3 : 1.8} />
              {item.badge && (
                <span
                  style={{
                    position: 'absolute',
                    top: '6px',
                    right: '6px',
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    backgroundColor: '#ef4444',
                    border: '1.5px solid #ffffff',
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom section icons */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%', alignItems: 'center' }}>
        {bottomNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectNav && onSelectNav(item.id)}
              title={item.label}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: isActive ? '#eff6ff' : 'transparent',
                color: isActive ? '#2563eb' : '#94a3b8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Icon size={18} />
            </button>
          );
        })}
      </div>
    </aside>
  );
}
