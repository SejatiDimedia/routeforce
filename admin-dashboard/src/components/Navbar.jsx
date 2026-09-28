import React from 'react';
import BrandLogo from './BrandLogo.jsx';
import {
  RefreshCw,
  LogOut,
  MapPin,
  CheckCircle2,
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
        backgroundColor: '#0b192c',
        color: '#ffffff',
        height: '60px',
        padding: '0 1.75rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        zIndex: 50,
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
      }}
    >
      {/* Brand & Context */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
        <BrandLogo
          variant="horizontal"
          size={32}
          theme="dark"
          subtitle="Supervisor Portal"
        />

        <div style={{ height: '18px', width: '1px', backgroundColor: 'rgba(255, 255, 255, 0.15)' }} />

        {/* Territory Scope Indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#cbd5e1', fontSize: '0.8rem' }}>
          <MapPin size={14} color="#38bdf8" />
          <span style={{ fontWeight: '600' }}>East Bandung Territory</span>
        </div>
      </div>

      {/* Right Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        {/* System Online Status */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.72rem',
            fontWeight: '600',
            color: '#34d399',
            backgroundColor: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            padding: '0.25rem 0.6rem',
            borderRadius: '9999px',
          }}
        >
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10b981' }} />
          <span>Server Connected</span>
        </div>

        {/* Period Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#94a3b8' }}>
          <span>Period:</span>
          <select
            value={period}
            onChange={(e) => onPeriodChange(e.target.value)}
            style={{
              backgroundColor: '#1e293b',
              color: '#ffffff',
              border: '1px solid #334155',
              padding: '0.3rem 0.65rem',
              borderRadius: '6px',
              fontSize: '0.8rem',
              fontWeight: '600',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="2026-09">Sep 2026</option>
            <option value="2026-08">Aug 2026</option>
            <option value="2026-10">Oct 2026</option>
          </select>
        </div>

        {/* Sync Button */}
        <button
          onClick={onRefresh}
          disabled={loading}
          title="Sync Server Transactional Data"
          style={{
            backgroundColor: '#1e293b',
            color: '#38bdf8',
            border: '1px solid #334155',
            padding: '0.35rem 0.8rem',
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.8rem',
            fontWeight: '600',
            cursor: loading ? 'not-allowed' : 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>{loading ? 'Syncing...' : 'Sync Data'}</span>
        </button>

        {/* Staff Profile Pill */}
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
          <div
            style={{
              width: '28px',
              height: '28px',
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
            <div style={{ fontSize: '0.65rem', color: '#94a3b8', textTransform: 'capitalize' }}>
              {staff?.role === 'owner' ? 'Principal Owner' : 'Area Manager (Supervisor)'}
            </div>
          </div>
        </div>

        {/* Logout Button */}
        <button
          onClick={onLogout}
          title="Sign out of Dashboard"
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
          <span>Sign Out</span>
        </button>
      </div>
    </header>
  );
}
