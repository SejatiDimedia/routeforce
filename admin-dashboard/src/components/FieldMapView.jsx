import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  MapPin,
  Calendar,
  User,
  Navigation,
  CheckCircle2,
  AlertTriangle,
  Clock,
  RefreshCw,
  Layers,
  TrendingUp,
  MapPinOff,
  Search,
} from 'lucide-react';
import { getRouteTracking, getStaff, getTerritoriesWithStats } from '../services/api.js';
import { formatCurrency, formatNumber, formatTerritoryName } from '../services/dashboardLogic.js';

// Auto-adjust map view to encapsulate all store coordinates
function MapBoundsController({ stores, selectedStoreId }) {
  const map = useMap();

  useEffect(() => {
    if (!stores || stores.length === 0) return;

    if (selectedStoreId) {
      const selected = stores.find((s) => s.store_id === selectedStoreId);
      if (selected && selected.store_lat && selected.store_lng) {
        map.flyTo([selected.store_lat, selected.store_lng], 16, { duration: 1.2 });
        return;
      }
    }

    const validCoords = stores
      .filter((s) => s.store_lat && s.store_lng && s.store_lat !== 0 && s.store_lng !== 0)
      .map((s) => [s.store_lat, s.store_lng]);

    if (validCoords.length > 0) {
      const bounds = L.latLngBounds(validCoords);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
    }
  }, [stores, selectedStoreId, map]);

  return null;
}

// Generate styled Leaflet DivIcon with sequence number & status color
function createStoreIcon(item) {
  let bgColor = '#64748b'; // default pending slate
  let pulseHtml = '';

  if (item.status === 'completed') {
    if (!item.is_geofence_valid) {
      bgColor = '#ef4444'; // red violation
      pulseHtml = `<span style="position:absolute; top:-3px; right:-3px; width:8px; height:8px; background:#ef4444; border-radius:50%; box-shadow:0 0 6px #ef4444;"></span>`;
    } else {
      bgColor = '#10b981'; // green success
    }
  } else if (item.status === 'in_progress') {
    bgColor = '#f59e0b'; // amber in-progress
    pulseHtml = `<span style="position:absolute; inset:-4px; border:2px solid #f59e0b; border-radius:50%; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>`;
  }

  const html = `
    <div style="
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      background-color: ${bgColor};
      border: 2px solid #ffffff;
      border-radius: 50%;
      color: #ffffff;
      font-weight: 800;
      font-size: 11px;
      box-shadow: 0 2px 6px rgba(0,0,0,0.25);
      cursor: pointer;
      transform: translate(-14px, -14px);
    ">
      ${pulseHtml}
      <span>${item.sequence}</span>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-store-pin',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

// Generate check-in actual GPS pin icon
function createCheckinPinIcon() {
  const html = `
    <div style="
      width: 14px;
      height: 14px;
      background-color: #0284c7;
      border: 2px solid #ffffff;
      border-radius: 50%;
      box-shadow: 0 0 6px rgba(2, 132, 199, 0.7);
      transform: translate(-7px, -7px);
    "></div>
  `;
  return L.divIcon({
    html,
    className: 'custom-checkin-pin',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

export default function FieldMapView({
  token,
  showToast,
  isOwner = false,
  effectiveTerritory = 'ALL',
}) {
  const [territories, setTerritories] = useState([]);
  const [salesReps, setSalesReps] = useState([]);
  const [selectedTerritoryId, setSelectedTerritoryId] = useState('');
  const [selectedSalesRepId, setSelectedSalesRepId] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [geofenceThreshold, setGeofenceThreshold] = useState(100);

  const [loading, setLoading] = useState(false);
  const [trackingData, setTrackingData] = useState(null);
  const [selectedStoreId, setSelectedStoreId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // 1. Initial Load: Fetch Territories and Staff
  useEffect(() => {
    async function loadMaster() {
      if (!token) return;
      try {
        const [terrData, staffData] = await Promise.all([
          getTerritoriesWithStats(token).catch(() => []),
          getStaff(token, 'sales_rep').catch(() => []),
        ]);

        const terrList = Array.isArray(terrData) ? terrData : terrData.territories || [];
        const repsList = Array.isArray(staffData) ? staffData : staffData.staff || [];

        let filteredTerrs = terrList;
        let filteredReps = repsList;

        if (!isOwner && effectiveTerritory && effectiveTerritory !== 'ALL') {
          filteredTerrs = terrList.filter((t) => (t.id || t.ID) === effectiveTerritory);
          filteredReps = repsList.filter((r) => (r.territory_id || r.TerritoryID) === effectiveTerritory);
          setSelectedTerritoryId(effectiveTerritory);
        } else if (isOwner && effectiveTerritory && effectiveTerritory !== 'ALL') {
          filteredReps = repsList.filter((r) => (r.territory_id || r.TerritoryID) === effectiveTerritory);
          setSelectedTerritoryId(effectiveTerritory);
        } else {
          setSelectedTerritoryId('');
        }

        setTerritories(filteredTerrs);
        setSalesReps(filteredReps);

        if (filteredReps.length > 0) {
          const firstRep = filteredReps[0];
          setSelectedSalesRepId(firstRep.id || firstRep.StaffID);
        } else {
          setSelectedSalesRepId('');
        }
      } catch (err) {
        console.error('Failed to load master filters:', err);
      }
    }
    loadMaster();
  }, [token, isOwner, effectiveTerritory]);

  // Filter reps by selected territory
  const filteredReps = useMemo(() => {
    if (!selectedTerritoryId) return salesReps;
    return salesReps.filter(
      (r) => (r.territory_id || r.TerritoryID) === selectedTerritoryId
    );
  }, [salesReps, selectedTerritoryId]);

  // When filtered reps change, select first one if current selection is invalid
  useEffect(() => {
    if (filteredReps.length > 0) {
      const exists = filteredReps.some((r) => (r.id || r.StaffID) === selectedSalesRepId);
      if (!exists) {
        setSelectedSalesRepId(filteredReps[0].id || filteredReps[0].StaffID);
      }
    } else {
      setSelectedSalesRepId('');
    }
  }, [filteredReps, selectedSalesRepId]);

  // 2. Fetch Route Tracking Data
  const fetchTracking = useCallback(async () => {
    if (!selectedSalesRepId) return;
    setLoading(true);
    try {
      const data = await getRouteTracking(
        selectedSalesRepId,
        selectedDate,
        token,
        geofenceThreshold
      );
      setTrackingData(data);
    } catch (err) {
      if (showToast) {
        showToast('Failed to load route tracking map: ' + err.message);
      }
      setTrackingData(null);
    } finally {
      setLoading(false);
    }
  }, [selectedSalesRepId, selectedDate, geofenceThreshold, token, showToast]);

  useEffect(() => {
    fetchTracking();
  }, [fetchTracking]);

  // Stores in route
  const stores = trackingData?.stores || [];
  const summary = trackingData?.summary || {
    total_stores: 0,
    visited_stores: 0,
    pending_stores: 0,
    in_progress_stores: 0,
    compliance_rate_percent: 0,
    geofence_violations_count: 0,
    total_estimated_km: 0,
  };

  // Filtered stores for sidebar search
  const visibleStores = useMemo(() => {
    if (!searchQuery.trim()) return stores;
    const q = searchQuery.toLowerCase();
    return stores.filter(
      (s) =>
        s.store_name?.toLowerCase().includes(q) ||
        s.address?.toLowerCase().includes(q)
    );
  }, [stores, searchQuery]);

  // Coordinates array for Polyline route trail
  const routePolylineCoords = useMemo(() => {
    return stores
      .filter((s) => s.store_lat && s.store_lng && s.store_lat !== 0 && s.store_lng !== 0)
      .map((s) => [s.store_lat, s.store_lng]);
  }, [stores]);

  // Default Center Coordinate (Bandung / West Java default fallback)
  const defaultCenter = useMemo(() => {
    if (routePolylineCoords.length > 0) {
      return routePolylineCoords[0];
    }
    return [-6.9175, 107.6191];
  }, [routePolylineCoords]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* 1. Header & Filter Bar */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <h3
              style={{
                margin: 0,
                fontSize: '1.15rem',
                fontWeight: '700',
                color: '#0f172a',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <Navigation size={20} color="#0284c7" />
              <span>Field Map & Route Tracking</span>
            </h3>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: '700',
                color: '#0284c7',
                backgroundColor: '#eff6ff',
                padding: '0.15rem 0.55rem',
                borderRadius: '9999px',
                border: '1px solid #bfdbfe',
              }}
            >
              Geofence Audit
            </span>
          </div>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
            Planned route visualization, daily visit fulfillment status, and sales GPS check-in geofence audit
          </p>
        </div>

        {/* Filter Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          {/* Territory Context */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Layers size={15} color="#64748b" />
            {isOwner ? (
              <select
                value={selectedTerritoryId}
                onChange={(e) => setSelectedTerritoryId(e.target.value)}
                style={{
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '0.45rem 0.75rem',
                  fontSize: '0.82rem',
                  fontWeight: '500',
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                <option value="">All Territories</option>
                {territories.map((t) => (
                  <option key={t.id || t.ID} value={t.id || t.ID}>
                    {formatTerritoryName(t.name || t.Name)}
                  </option>
                ))}
              </select>
            ) : (
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '0.45rem 0.75rem',
                  fontSize: '0.82rem',
                  fontWeight: '600',
                }}
              >
                {formatTerritoryName(territories[0]?.name || territories[0]?.Name || 'Bandung East')}
              </div>
            )}
          </div>

          {/* Sales Rep Select */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <User size={15} color="#64748b" />
            <select
              value={selectedSalesRepId}
              onChange={(e) => setSelectedSalesRepId(e.target.value)}
              style={{
                backgroundColor: '#ffffff',
                color: '#0f172a',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '0.45rem 0.75rem',
                fontSize: '0.82rem',
                fontWeight: '500',
                cursor: 'pointer',
                minWidth: '160px',
                outline: 'none',
              }}
            >
              {filteredReps.length === 0 ? (
                <option value="">No sales reps available</option>
              ) : (
                filteredReps.map((r) => {
                  const id = r.id || r.StaffID;
                  const name = r.name || r.Name;
                  const terrId = r.territory_id || r.TerritoryID;
                  const terr = territories.find((t) => (t.id || t.ID) === terrId);
                  const terrSuffix = !selectedTerritoryId && terr ? ` (${terr.name || terr.Name})` : '';
                  return (
                    <option key={id} value={id}>
                      {name}{terrSuffix}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          {/* Date Picker */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Calendar size={15} color="#64748b" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              style={{
                backgroundColor: '#ffffff',
                color: '#0f172a',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '0.42rem 0.75rem',
                fontSize: '0.82rem',
                fontWeight: '500',
                outline: 'none',
              }}
            />
          </div>

          {/* Geofence Threshold */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#f8fafc',
              padding: '0.3rem 0.65rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
            }}
            title="Sales rep GPS check-in distance tolerance from store coordinate"
          >
            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '500' }}>Radius:</span>
            <select
              value={geofenceThreshold}
              onChange={(e) => setGeofenceThreshold(Number(e.target.value))}
              style={{
                backgroundColor: 'transparent',
                color: '#0284c7',
                border: 'none',
                fontSize: '0.82rem',
                fontWeight: '700',
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              <option value={50}>50m</option>
              <option value={100}>100m</option>
              <option value={200}>200m</option>
              <option value={500}>500m</option>
            </select>
          </div>

          {/* Refresh Button */}
          <button
            onClick={fetchTracking}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '0.5rem 0.95rem',
              fontSize: '0.82rem',
              fontWeight: '600',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.7 : 1,
              boxShadow: '0 1px 2px rgba(2, 132, 199, 0.2)',
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>{loading ? 'Loading...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* 2. KPI Summary Ribbon */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '1rem',
        }}
      >
        {/* 1. Target Outlet */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          }}
        >
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '8px',
              backgroundColor: '#eff6ff',
              color: '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <MapPin size={19} />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '500' }}>
              Target Outlets
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.02em', marginTop: '0.1rem' }}>
              {formatNumber(summary.total_stores)} <span style={{ fontSize: '0.8rem', fontWeight: '500', color: '#64748b' }}>Stores</span>
            </div>
            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
              Today's scheduled route
            </div>
          </div>
        </div>

        {/* 2. Selesai Dikunjungi */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          }}
        >
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '8px',
              backgroundColor: '#ecfdf5',
              color: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <CheckCircle2 size={19} />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '500' }}>
              Completed Visits
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.02em', marginTop: '0.1rem' }}>
              {formatNumber(summary.visited_stores)} <span style={{ fontSize: '0.8rem', fontWeight: '500', color: '#64748b' }}>/ {formatNumber(summary.total_stores)}</span>
            </div>
            <div style={{ fontSize: '0.7rem', color: '#059669', fontWeight: '600' }}>
              {summary.compliance_rate_percent}% Fulfilled
            </div>
          </div>
        </div>

        {/* 3. Status Progres */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          }}
        >
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '8px',
              backgroundColor: '#fef3c7',
              color: '#d97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Clock size={19} />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '500' }}>
              Visit Status
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.02em', marginTop: '0.1rem' }}>
              <span style={{ color: '#d97706' }}>{formatNumber(summary.in_progress_stores)} Active</span>{' '}
              <span style={{ color: '#cbd5e1' }}>•</span>{' '}
              <span style={{ color: '#64748b' }}>{formatNumber(summary.pending_stores)} Queued</span>
            </div>
            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
              In progress & remaining
            </div>
          </div>
        </div>

        {/* 4. Pelanggaran Radius (Geofence Audit) */}
        <div
          style={{
            backgroundColor: summary.geofence_violations_count > 0 ? '#fffdfa' : '#ffffff',
            borderRadius: '10px',
            border: `1px solid ${summary.geofence_violations_count > 0 ? '#fecaca' : '#e2e8f0'}`,
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          }}
        >
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '8px',
              backgroundColor: summary.geofence_violations_count > 0 ? '#fef2f2' : '#ecfdf5',
              color: summary.geofence_violations_count > 0 ? '#dc2626' : '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {summary.geofence_violations_count > 0 ? <AlertTriangle size={19} /> : <CheckCircle2 size={19} />}
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '500' }}>
              Geofence Compliance
            </div>
            <div
              style={{
                fontSize: '1.25rem',
                fontWeight: '800',
                color: summary.geofence_violations_count > 0 ? '#dc2626' : '#059669',
                letterSpacing: '-0.02em',
                marginTop: '0.1rem',
              }}
            >
              {formatNumber(summary.geofence_violations_count)}{' '}
              <span style={{ fontSize: '0.8rem', fontWeight: '500', color: summary.geofence_violations_count > 0 ? '#dc2626' : '#64748b' }}>
                Violations
              </span>
            </div>
            <div
              style={{
                fontSize: '0.7rem',
                color: summary.geofence_violations_count > 0 ? '#dc2626' : '#059669',
                fontWeight: '600',
              }}
            >
              {summary.geofence_violations_count > 0
                ? `Check-in out of radius > ${formatNumber(geofenceThreshold)}m`
                : '100% valid check-in within radius'}
            </div>
          </div>
        </div>

        {/* 5. Estimasi Jarak Rute */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          }}
        >
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              color: '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <TrendingUp size={19} />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '500' }}>
              Estimated Route Distance
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.02em', marginTop: '0.1rem' }}>
              {formatNumber(summary.total_estimated_km, 1)} <span style={{ fontSize: '0.8rem', fontWeight: '500', color: '#64748b' }}>km</span>
            </div>
            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
              Total estimated route path
            </div>
          </div>
        </div>
      </div>

      {/* 3. Main Workspace: Map Canvas + Timeline Sidebar */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 350px',
          gap: '1rem',
          minHeight: '620px',
        }}
      >
        {/* Left: Leaflet Interactive Map */}
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            overflow: 'hidden',
            position: 'relative',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
            minHeight: '620px',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {stores.length === 0 && !loading && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: 'rgba(255, 255, 255, 0.88)',
                backdropFilter: 'blur(4px)',
                zIndex: 1000,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#64748b',
                gap: '0.75rem',
              }}
            >
              <MapPinOff size={42} color="#64748b" />
              <div style={{ fontSize: '1rem', fontWeight: '700', color: '#0f172a' }}>
                No Scheduled Route Found
              </div>
              <div style={{ fontSize: '0.82rem', maxWidth: '320px', textAlign: 'center', color: '#64748b' }}>
                No scheduled store visits or unregistered coordinates for the selected sales rep on this date.
              </div>
            </div>
          )}

          {/* Map Controls Overlay Legend */}
          <div
            style={{
              position: 'absolute',
              top: '12px',
              right: '12px',
              zIndex: 1000,
              backgroundColor: 'rgba(255, 255, 255, 0.95)',
              backdropFilter: 'blur(8px)',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '0.75rem 0.95rem',
              fontSize: '0.75rem',
              color: '#0f172a',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.4rem',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
            }}
          >
            <div style={{ fontWeight: '700', color: '#64748b', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Map Legend
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#10b981', flexShrink: 0 }}></span>
              <span style={{ color: '#334155' }}>Completed (In Radius)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#ef4444', flexShrink: 0 }}></span>
              <span style={{ color: '#334155' }}>Check-in Out of Radius ({`>`}{formatNumber(geofenceThreshold)}m)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#f59e0b', flexShrink: 0 }}></span>
              <span style={{ color: '#334155' }}>In Progress (Active)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#64748b', flexShrink: 0 }}></span>
              <span style={{ color: '#334155' }}>Pending (Scheduled)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ width: '14px', height: '3px', backgroundColor: '#0284c7', borderRadius: '2px', flexShrink: 0 }}></span>
              <span style={{ color: '#334155' }}>Planned Route Trajectory</span>
            </div>
          </div>

          <MapContainer
            center={defaultCenter}
            zoom={13}
            style={{ width: '100%', height: '100%', minHeight: '620px', flex: 1 }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            <MapBoundsController stores={stores} selectedStoreId={selectedStoreId} />

            {/* Polyline Route Line */}
            {routePolylineCoords.length > 1 && (
              <Polyline
                positions={routePolylineCoords}
                pathOptions={{
                  color: '#0284c7',
                  weight: 3.5,
                  dashArray: '8, 8',
                  opacity: 0.85,
                }}
              />
            )}

            {/* Store Markers & Geofence Radii */}
            {stores.map((item) => {
              if (!item.store_lat || !item.store_lng || item.store_lat === 0 || item.store_lng === 0) {
                return null;
              }

              return (
                <React.Fragment key={item.store_id}>
                  {/* Geofence Tolerance Circle around Store */}
                  {item.status === 'completed' && (
                    <Circle
                      center={[item.store_lat, item.store_lng]}
                      radius={geofenceThreshold}
                      pathOptions={{
                        color: item.is_geofence_valid ? '#10b981' : '#ef4444',
                        fillColor: item.is_geofence_valid ? '#10b981' : '#ef4444',
                        fillOpacity: 0.12,
                        weight: 1.5,
                        dashArray: '4, 4',
                      }}
                    />
                  )}

                  {/* Actual Checkin Pin (if sales checked in and has coordinates) */}
                  {item.status === 'completed' && item.checkin_lat && item.checkin_lng && (
                    <>
                      <Marker
                        position={[item.checkin_lat, item.checkin_lng]}
                        icon={createCheckinPinIcon()}
                      >
                        <Popup>
                          <div style={{ fontSize: '0.8rem', color: '#0f172a', padding: '0.2rem' }}>
                            <strong style={{ color: '#0284c7' }}>Sales GPS Check-in Point</strong>
                            <div style={{ marginTop: '0.25rem', color: '#64748b' }}>
                              Distance delta:{' '}
                              <strong style={{ color: item.is_geofence_valid ? '#059669' : '#dc2626' }}>
                                {formatNumber(item.distance_meters)} meters
                              </strong>{' '}
                              from registered store coordinate.
                            </div>
                          </div>
                        </Popup>
                      </Marker>

                      {/* Line connecting store coordinate and actual check-in GPS */}
                      <Polyline
                        positions={[
                          [item.store_lat, item.store_lng],
                          [item.checkin_lat, item.checkin_lng],
                        ]}
                        pathOptions={{
                          color: item.is_geofence_valid ? '#10b981' : '#ef4444',
                          weight: 2,
                          dashArray: '4, 4',
                        }}
                      />
                    </>
                  )}

                  {/* Main Store Pin Marker */}
                  <Marker
                    position={[item.store_lat, item.store_lng]}
                    icon={createStoreIcon(item)}
                    eventHandlers={{
                      click: () => setSelectedStoreId(item.store_id),
                    }}
                  >
                    <Popup>
                      <div style={{ minWidth: '220px', color: '#0f172a', padding: '0.2rem 0' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                          <span
                            style={{
                              backgroundColor: '#eff6ff',
                              color: '#0284c7',
                              fontSize: '0.7rem',
                              fontWeight: '800',
                              padding: '0.1rem 0.45rem',
                              borderRadius: '4px',
                            }}
                          >
                            #{item.sequence}
                          </span>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: '700',
                              color:
                                item.status === 'completed'
                                  ? item.is_geofence_valid
                                    ? '#059669'
                                    : '#dc2626'
                                  : item.status === 'in_progress'
                                  ? '#d97706'
                                  : '#64748b',
                            }}
                          >
                            {item.status === 'completed'
                              ? item.is_geofence_valid
                                ? '✓ Valid Visit'
                                : '⚠️ OUT OF RADIUS'
                              : item.status === 'in_progress'
                              ? 'In Progress'
                              : 'Pending'}
                          </span>
                        </div>

                        <div style={{ fontWeight: '700', fontSize: '0.92rem', marginTop: '0.35rem' }}>
                          {item.store_name}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.15rem' }}>
                          {item.address || 'Address unavailable'}
                        </div>

                        <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '0.5rem 0' }} />

                        {item.status === 'completed' ? (
                          <div style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <div>
                              Check-in:{' '}
                              <strong>
                                {item.checkin_time ? new Date(item.checkin_time).toLocaleTimeString('en-US') : '-'}
                              </strong>
                            </div>
                            <div>
                              Duration:{' '}
                              <strong>{formatNumber(item.duration_minutes || 0)} mins</strong>
                            </div>
                            <div
                              style={{
                                color: item.is_geofence_valid ? '#059669' : '#dc2626',
                                fontWeight: '700',
                                marginTop: '0.2rem',
                              }}
                            >
                              Check-in Distance: {formatNumber(item.distance_meters)} m ({item.is_geofence_valid ? 'Within Radius' : `Exceeds ${formatNumber(geofenceThreshold)}m`})
                            </div>
                          </div>
                        ) : item.status === 'in_progress' ? (
                          <div style={{ fontSize: '0.75rem', color: '#d97706' }}>
                            Check-in started:{' '}
                            <strong>
                              {item.checkin_time ? new Date(item.checkin_time).toLocaleTimeString('en-US') : '-'}
                            </strong>
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            Awaiting sales rep arrival.
                          </div>
                        )}
                      </div>
                    </Popup>
                  </Marker>
                </React.Fragment>
              );
            })}
          </MapContainer>
        </div>

        {/* Right: Route Timeline Sidebar */}
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
          }}
        >
          {/* Timeline Header */}
          <div
            style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid #e2e8f0',
              backgroundColor: '#fafbfc',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: '700', color: '#0f172a', fontSize: '0.92rem' }}>
                Route Sequence ({formatNumber(stores.length)})
              </div>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: '700',
                  color: '#0284c7',
                  backgroundColor: '#eff6ff',
                  padding: '0.15rem 0.55rem',
                  borderRadius: '9999px',
                  border: '1px solid #bfdbfe',
                }}
              >
                {trackingData?.sales_rep?.name || 'Sales Rep'}
              </span>
            </div>

            {/* Quick search input */}
            <div style={{ position: 'relative', marginTop: '0.75rem' }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: '0.65rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#64748b',
                }}
              />
              <input
                type="text"
                placeholder="Search stores in route..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  backgroundColor: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '0.45rem 0.65rem 0.45rem 2rem',
                  fontSize: '0.8rem',
                  color: '#0f172a',
                  boxSizing: 'border-box',
                  outline: 'none',
                }}
              />
            </div>
          </div>

          {/* Timeline List Scrollable */}
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '0.75rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              maxHeight: '520px',
            }}
          >
            {visibleStores.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#64748b', fontSize: '0.8rem', padding: '2rem 1rem' }}>
                No matching stores found.
              </div>
            ) : (
              visibleStores.map((item) => {
                const isSelected = selectedStoreId === item.store_id;

                let statusBadgeBg = '#f1f5f9';
                let statusBadgeText = '#64748b';
                let statusBadgeBorder = '#e2e8f0';
                let statusLabel = 'Pending';

                if (item.status === 'completed') {
                  if (item.is_geofence_valid) {
                    statusBadgeBg = '#ecfdf5';
                    statusBadgeText = '#059669';
                    statusBadgeBorder = '#a7f3d0';
                    statusLabel = 'Completed';
                  } else {
                    statusBadgeBg = '#fef2f2';
                    statusBadgeText = '#dc2626';
                    statusBadgeBorder = '#fecaca';
                    statusLabel = `Breach +${formatNumber(item.distance_meters)}m`;
                  }
                } else if (item.status === 'in_progress') {
                  statusBadgeBg = '#fef3c7';
                  statusBadgeText = '#b45309';
                  statusBadgeBorder = '#fde68a';
                  statusLabel = 'In Progress';
                }

                return (
                  <div
                    key={item.store_id}
                    onClick={() => setSelectedStoreId(item.store_id)}
                    style={{
                      backgroundColor: isSelected ? '#f0f9ff' : '#ffffff',
                      border: isSelected ? '1px solid #0284c7' : '1px solid #e2e8f0',
                      borderRadius: '8px',
                      padding: '0.75rem',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.3rem',
                      boxShadow: isSelected ? '0 1px 3px rgba(2, 132, 199, 0.12)' : '0 1px 2px rgba(0, 0, 0, 0.02)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <span
                          style={{
                            width: '22px',
                            height: '22px',
                            borderRadius: '50%',
                            backgroundColor:
                              item.status === 'completed'
                                ? item.is_geofence_valid
                                  ? '#10b981'
                                  : '#ef4444'
                                : item.status === 'in_progress'
                                ? '#f59e0b'
                                : '#64748b',
                            color: '#ffffff',
                            fontSize: '0.7rem',
                            fontWeight: '800',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {item.sequence}
                        </span>
                        <span
                          style={{
                            fontSize: '0.85rem',
                            fontWeight: '700',
                            color: isSelected ? '#0284c7' : '#0f172a',
                          }}
                        >
                          {item.store_name}
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: '700',
                          padding: '0.15rem 0.5rem',
                          borderRadius: '9999px',
                          backgroundColor: statusBadgeBg,
                          color: statusBadgeText,
                          border: `1px solid ${statusBadgeBorder}`,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.75rem', color: '#64748b', paddingLeft: '1.85rem' }}>
                      {item.address || 'Address unavailable'}
                    </div>

                    {item.status === 'completed' && (
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '0.72rem',
                          color: '#64748b',
                          paddingLeft: '1.85rem',
                          marginTop: '0.15rem',
                        }}
                      >
                        <span>
                          {item.checkin_time ? new Date(item.checkin_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '-'} ({formatNumber(item.duration_minutes || 0)}m)
                        </span>
                        <span
                          style={{
                            color: item.is_geofence_valid ? '#059669' : '#dc2626',
                            fontWeight: '700',
                          }}
                        >
                          Δ {formatNumber(item.distance_meters)}m
                        </span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
