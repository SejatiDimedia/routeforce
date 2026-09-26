import React from 'react';
import {
  Plus,
  Mail,
  Rocket,
  Bell,
  ChevronDown,
  LogOut,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';

export default function Navbar({
  staff,
  period,
  onPeriodChange,
  onRefresh,
  onLogout,
  loading,
}) {
  return (
    <header
      style={{
        backgroundColor: '#0b192c', // Deep midnight navy matching reference
        color: '#ffffff',
        height: '65px',
        padding: '0 1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        zIndex: 50,
        boxShadow: '0 2px 4px rgba(0, 0, 0, 0.15)',
      }}
    >
      {/* Left: Brand Logo & Title */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        {/* Growth wave bars logo */}
        <div
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '8px',
            backgroundColor: '#0284c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
          }}
        >
          <TrendingUp size={20} strokeWidth={2.5} />
        </div>

        <div>
          <span style={{ fontSize: '1.25rem', fontWeight: '800', letterSpacing: '-0.02em', color: '#ffffff' }}>
            RouteForce
          </span>
          <span style={{ marginLeft: '0.4rem', fontSize: '0.72rem', color: '#38bdf8', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Distribution SFA
          </span>
        </div>
      </div>

      {/* Right: Actions, Notifications & Profile matching the reference */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        {/* Period Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#94a3b8' }}>
          <span>Periode:</span>
          <select
            value={period}
            onChange={(e) => onPeriodChange(e.target.value)}
            style={{
              backgroundColor: '#1e293b',
              color: '#ffffff',
              border: '1px solid #334155',
              padding: '0.35rem 0.65rem',
              borderRadius: '6px',
              fontSize: '0.8rem',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="2026-09">Sep 2026</option>
            <option value="2026-08">Agu 2026</option>
            <option value="2026-10">Okt 2026</option>
          </select>
        </div>

        {/* Sync Button */}
        <button
          onClick={onRefresh}
          disabled={loading}
          title="Sinkronisasi Data"
          style={{
            backgroundColor: '#1e293b',
            color: '#38bdf8',
            border: '1px solid #334155',
            padding: '0.35rem 0.65rem',
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.78rem',
            fontWeight: '600',
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>Sync</span>
        </button>

        {/* Cyan round Plus Action Button */}
        <button
          title="Buat Order Baru"
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            backgroundColor: '#0284c7', // Bright cyan/blue circle from reference
            border: 'none',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 2px 4px rgba(2, 132, 199, 0.4)',
          }}
        >
          <Plus size={18} strokeWidth={2.8} />
        </button>

        {/* Icon Action Buttons: Mail with pink dot, Rocket, Bell */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button
            title="Pesan / Notifikasi"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              backgroundColor: '#1e293b',
              border: 'none',
              color: '#cbd5e1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              position: 'relative',
            }}
          >
            <Mail size={16} />
            <span
              style={{
                position: 'absolute',
                top: '5px',
                right: '5px',
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                backgroundColor: '#f43f5e', // Pink notification dot from reference
              }}
            />
          </button>

          <button
            title="Performa Rute"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              backgroundColor: '#1e293b',
              border: 'none',
              color: '#cbd5e1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <Rocket size={16} />
          </button>

          <button
            title="Notifikasi Gudang & Order"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              backgroundColor: '#1e293b',
              border: 'none',
              color: '#cbd5e1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <Bell size={16} />
          </button>
        </div>

        {/* User Profile Pill matching reference */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            padding: '0.25rem 0.65rem 0.25rem 0.35rem',
            backgroundColor: '#1e293b',
            borderRadius: '9999px',
            border: '1px solid #334155',
            cursor: 'pointer',
          }}
        >
          {/* Avatar with circle photo/badge */}
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              backgroundColor: '#0284c7',
              color: '#fff',
              fontSize: '0.8rem',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {(staff?.name || 'Siti')[0]}
          </div>

          <div style={{ lineHeight: '1.2' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: '700', color: '#ffffff' }}>
              {staff?.name || 'Siti Supervisor'}
            </div>
            <div style={{ fontSize: '0.68rem', color: '#94a3b8', textTransform: 'capitalize' }}>
              {staff?.role === 'owner' ? 'Principal Owner' : 'Area Manager (Supervisor)'}
            </div>
          </div>

          <ChevronDown size={14} color="#94a3b8" />
        </div>

        {/* Logout */}
        <button
          onClick={onLogout}
          title="Keluar"
          style={{
            background: 'none',
            border: 'none',
            color: '#ef4444',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            padding: '0.35rem',
          }}
        >
          <LogOut size={16} />
        </button>
      </div>
    </header>
  );
}
