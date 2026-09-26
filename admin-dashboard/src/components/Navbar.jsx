import React from 'react';
import {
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
        height: '62px',
        padding: '0 1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        zIndex: 50,
        boxShadow: '0 2px 6px rgba(0, 0, 0, 0.12)',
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
          <TrendingUp size={19} strokeWidth={2.5} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '1.2rem', fontWeight: '800', letterSpacing: '-0.02em', color: '#ffffff' }}>
            RouteForce
          </span>
          <span
            style={{
              fontSize: '0.68rem',
              color: '#38bdf8',
              backgroundColor: 'rgba(2, 132, 199, 0.2)',
              padding: '0.15rem 0.45rem',
              borderRadius: '4px',
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
            }}
          >
            Distribution SFA
          </span>
        </div>
      </div>

      {/* Right: Functional Controls & Profile */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
        {/* SFA Live Status Badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.72rem',
            fontWeight: '600',
            color: '#34d399',
            backgroundColor: 'rgba(16, 185, 129, 0.15)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            padding: '0.25rem 0.55rem',
            borderRadius: '9999px',
          }}
        >
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10b981' }} />
          Server Online
        </div>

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
          title="Sinkronisasi Data Transaksional"
          style={{
            backgroundColor: '#1e293b',
            color: '#38bdf8',
            border: '1px solid #334155',
            padding: '0.35rem 0.75rem',
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.8rem',
            fontWeight: '600',
            cursor: loading ? 'not-allowed' : 'pointer',
            transition: 'background-color 0.15s ease',
          }}
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>{loading ? 'Sinkron...' : 'Sync'}</span>
        </button>

        {/* User Profile Pill */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            padding: '0.25rem 0.75rem 0.25rem 0.35rem',
            backgroundColor: '#1e293b',
            borderRadius: '9999px',
            border: '1px solid #334155',
          }}
        >
          {/* Avatar with circle badge */}
          <div
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              backgroundColor: '#0284c7',
              color: '#ffffff',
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
            <div style={{ fontSize: '0.8rem', fontWeight: '700', color: '#ffffff' }}>
              {staff?.name || 'Siti Supervisor'}
            </div>
            <div style={{ fontSize: '0.68rem', color: '#94a3b8', textTransform: 'capitalize' }}>
              {staff?.role === 'owner' ? 'Principal Owner' : 'Area Manager (Supervisor)'}
            </div>
          </div>
        </div>

        {/* Logout Button */}
        <button
          onClick={onLogout}
          title="Keluar Akun"
          style={{
            background: 'none',
            border: 'none',
            color: '#f87171',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
            padding: '0.35rem 0.5rem',
            borderRadius: '6px',
            fontSize: '0.78rem',
            fontWeight: '600',
          }}
        >
          <LogOut size={15} />
          <span>Keluar</span>
        </button>
      </div>
    </header>
  );
}
