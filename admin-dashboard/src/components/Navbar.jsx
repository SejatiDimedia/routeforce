import React from 'react';
import { ShieldCheck, RefreshCw, LogOut, BarChart3, CheckCircle2 } from 'lucide-react';

export default function Navbar({ staff, period, onPeriodChange, onRefresh, onLogout, activeTab, onTabChange, loading }) {
  return (
    <header style={{
      backgroundColor: '#0f172a',
      color: '#f8fafc',
      padding: '0.85rem 1.5rem',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottom: '1px solid #1e293b',
      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
      position: 'sticky',
      top: 0,
      zIndex: 50,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <div style={{
            width: '36px',
            height: '36px',
            borderRadius: '8px',
            backgroundColor: '#2563eb',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 'bold',
            fontSize: '1.2rem',
            color: '#fff',
          }}>
            RF
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700', letterSpacing: '-0.025em' }}>
              RouteForce
            </h1>
            <span style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Admin & Reporting Dashboard
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            onClick={() => onTabChange('overview')}
            style={{
              padding: '0.45rem 0.9rem',
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              backgroundColor: activeTab === 'overview' ? '#2563eb' : 'transparent',
              color: activeTab === 'overview' ? '#ffffff' : '#94a3b8',
              transition: 'all 0.15s ease',
            }}
          >
            <BarChart3 size={16} />
            Analytics & Reports
          </button>
          <button
            onClick={() => onTabChange('orders')}
            style={{
              padding: '0.45rem 0.9rem',
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              backgroundColor: activeTab === 'orders' ? '#2563eb' : 'transparent',
              color: activeTab === 'orders' ? '#ffffff' : '#94a3b8',
              transition: 'all 0.15s ease',
            }}
          >
            <CheckCircle2 size={16} />
            Order Approvals
          </button>
        </nav>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        {/* Period Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}>
          <label htmlFor="period-select" style={{ color: '#94a3b8', fontWeight: '500' }}>Periode:</label>
          <select
            id="period-select"
            value={period}
            onChange={(e) => onPeriodChange(e.target.value)}
            style={{
              backgroundColor: '#1e293b',
              color: '#f8fafc',
              border: '1px solid #334155',
              padding: '0.35rem 0.6rem',
              borderRadius: '6px',
              fontSize: '0.85rem',
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            <option value="2026-09">September 2026</option>
            <option value="2026-08">Agustus 2026</option>
            <option value="2026-10">Oktober 2026</option>
          </select>
        </div>

        <button
          onClick={onRefresh}
          disabled={loading}
          title="Refresh Data"
          style={{
            backgroundColor: '#1e293b',
            color: '#f8fafc',
            border: '1px solid #334155',
            padding: '0.35rem 0.7rem',
            borderRadius: '6px',
            cursor: loading ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
            fontSize: '0.8rem',
            opacity: loading ? 0.6 : 1,
          }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Sync
        </button>

        {/* Staff badge */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.3rem 0.7rem',
          backgroundColor: '#1e293b',
          borderRadius: '9999px',
          border: '1px solid #334155',
        }}>
          <ShieldCheck size={16} color="#38bdf8" />
          <div style={{ fontSize: '0.78rem' }}>
            <span style={{ fontWeight: '600', color: '#f8fafc' }}>{staff?.name || 'Staff'}</span>
            <span style={{ marginLeft: '0.4rem', color: '#38bdf8', textTransform: 'capitalize', fontWeight: '500' }}>
              ({staff?.role || 'supervisor'})
            </span>
          </div>
        </div>

        <button
          onClick={onLogout}
          title="Logout"
          style={{
            backgroundColor: '#ef4444',
            color: '#fff',
            border: 'none',
            padding: '0.4rem 0.8rem',
            borderRadius: '6px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
            fontSize: '0.8rem',
            fontWeight: '600',
          }}
        >
          <LogOut size={14} />
          Keluar
        </button>
      </div>
    </header>
  );
}
