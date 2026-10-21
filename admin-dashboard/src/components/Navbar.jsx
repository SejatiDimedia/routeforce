import React from 'react';
import BrandLogo from './BrandLogo.jsx';
import NotificationBell from './NotificationBell.jsx';
import { RefreshCw, LogOut, MapPin } from 'lucide-react';
import { formatTerritoryName } from '../services/dashboardLogic.js';


export default function Navbar({
  staff,
  period,
  onPeriodChange,
  onRefresh,
  onLogout,
  loading,
  selectedTerritory = 'ALL',
  onSelectTerritory,
  territories = [],
  onSelectOrder,
}) {
  const isOwner = staff?.role === 'owner';
  const isWarehouseStaff = staff?.role === 'warehouse_staff';
  const roleLabel = isOwner ? 'Owner' : isWarehouseStaff ? 'Warehouse Staff' : 'Supervisor';
  const staffInitial = (staff?.name || (isOwner ? 'O' : isWarehouseStaff ? 'W' : 'S'))[0]?.toUpperCase();

  return (
    <header
      style={{
        backgroundColor: '#090d16',
        color: '#ffffff',
        height: '56px',
        padding: '0 1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        zIndex: 50,
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
      }}
    >
      {/* Left: Brand & Territory Context */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <BrandLogo variant="mark" size={26} theme="dark" />
          <span
            style={{
              fontSize: '1rem',
              fontWeight: '700',
              color: '#ffffff',
              letterSpacing: '-0.02em',
            }}
          >
            Route<span style={{ color: '#38bdf8' }}>Force</span>
          </span>
        </div>

        <div style={{ height: '14px', width: '1px', backgroundColor: 'rgba(255, 255, 255, 0.15)' }} />

        {/* Territory Scope / Context */}
        {isOwner ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <MapPin size={13} color="#94a3b8" />
            <select
              value={selectedTerritory}
              onChange={(e) => onSelectTerritory && onSelectTerritory(e.target.value)}
              title="Filter distribution territory"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.06)',
                color: '#f1f5f9',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                padding: '0.25rem 0.6rem',
                borderRadius: '6px',
                fontSize: '0.8rem',
                fontWeight: '600',
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              <option value="ALL">All Territories</option>
              {territories.map((t) => (
                <option key={t.id} value={t.id}>
                  {formatTerritoryName(t.name)}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.8rem',
              color: '#cbd5e1',
              fontWeight: '600',
            }}
          >
            <MapPin size={13} color="#38bdf8" />
            <span>Bandung East</span>
          </div>
        )}
      </div>

      {/* Right: Controls & Account */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        {/* Connection status indicator */}
        <span
          title="Server connected"
          style={{
            width: '7px',
            height: '7px',
            borderRadius: '50%',
            backgroundColor: '#10b981',
            display: 'inline-block',
          }}
        />

        {/* Reporting Period */}
        <select
          value={period}
          onChange={(e) => onPeriodChange(e.target.value)}
          title="Reporting period"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.05)',
            color: '#e2e8f0',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            padding: '0.25rem 0.6rem',
            borderRadius: '6px',
            fontSize: '0.78rem',
            fontWeight: '600',
            outline: 'none',
            cursor: 'pointer',
          }}
        >
          <option value="2026-09">Sep 2026</option>
          <option value="2026-08">Aug 2026</option>
          <option value="2026-10">Oct 2026</option>
        </select>

        {/* Refresh button */}
        <button
          onClick={onRefresh}
          disabled={loading}
          title="Refresh dashboard data"
          style={{
            backgroundColor: 'transparent',
            color: '#94a3b8',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            width: '30px',
            height: '30px',
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: loading ? 'not-allowed' : 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>

        {/* Phase 12: Notification Bell */}
        <NotificationBell onSelectOrder={onSelectOrder} />

        <div style={{ height: '14px', width: '1px', backgroundColor: 'rgba(255, 255, 255, 0.12)' }} />

        {/* User Identity */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div
            style={{
              width: '26px',
              height: '26px',
              borderRadius: '50%',
              backgroundColor: '#1e293b',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              color: '#ffffff',
              fontSize: '0.75rem',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {staffInitial}
          </div>
          <span style={{ fontSize: '0.8rem', fontWeight: '600', color: '#f1f5f9' }}>
            {staff?.name?.split(' ')[0] || (isOwner ? 'Owner' : 'Supervisor')}
          </span>
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: '600',
              color: isOwner ? '#c084fc' : '#38bdf8',
              backgroundColor: isOwner ? 'rgba(192, 132, 252, 0.12)' : 'rgba(56, 189, 248, 0.12)',
              padding: '0.1rem 0.45rem',
              borderRadius: '4px',
            }}
          >
            {roleLabel}
          </span>
        </div>

        {/* Sign Out */}
        <button
          onClick={onLogout}
          title="Sign out of Dashboard"
          style={{
            backgroundColor: 'transparent',
            border: 'none',
            color: '#94a3b8',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
            padding: '0.25rem 0.45rem',
            borderRadius: '6px',
            fontSize: '0.78rem',
            fontWeight: '600',
            transition: 'color 0.15s ease',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = '#f87171')}
          onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
        >
          <LogOut size={14} />
          <span>Sign Out</span>
        </button>
      </div>
    </header>
  );
}
