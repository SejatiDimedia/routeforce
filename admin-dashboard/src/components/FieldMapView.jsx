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
  CircleDot,
  RefreshCw,
  Layers,
  ChevronRight,
  TrendingUp,
  MapPinOff,
} from 'lucide-react';
import { getRouteTracking, getStaff, getTerritoriesWithStats } from '../services/api.js';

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
  let bgColor = '#64748b'; // default pending gray
  let borderColor = '#334155';
  let pulseHtml = '';

  if (item.status === 'completed') {
    if (!item.is_geofence_valid) {
      bgColor = '#ef4444'; // red violation
      borderColor = '#991b1b';
      pulseHtml = `<span style="position:absolute; top:-3px; right:-3px; width:8px; height:8px; background:#ef4444; border-radius:50%; box-shadow:0 0 6px #ef4444;"></span>`;
    } else {
      bgColor = '#10b981'; // green success
      borderColor = '#047857';
    }
  } else if (item.status === 'in_progress') {
    bgColor = '#f59e0b'; // amber in-progress
    borderColor = '#b45309';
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
      box-shadow: 0 4px 10px rgba(0,0,0,0.35);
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
      background-color: #3b82f6;
      border: 2px solid #ffffff;
      border-radius: 50%;
      box-shadow: 0 0 8px rgba(59, 130, 246, 0.8);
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

export default function FieldMapView({ token, showToast }) {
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
      try {
        const [terrData, staffData] = await Promise.all([
          getTerritoriesWithStats(token).catch(() => []),
          getStaff(token, 'sales_rep').catch(() => []),
        ]);

        const terrList = Array.isArray(terrData) ? terrData : terrData.territories || [];
        const repsList = Array.isArray(staffData) ? staffData : staffData.staff || [];

        setTerritories(terrList);
        setSalesReps(repsList);

        // Auto select first territory & rep if available
        if (repsList.length > 0) {
          const firstRep = repsList[0];
          setSelectedSalesRepId(firstRep.id || firstRep.StaffID);
          if (firstRep.territory_id || firstRep.TerritoryID) {
            setSelectedTerritoryId(firstRep.territory_id || firstRep.TerritoryID);
          }
        } else if (terrList.length > 0) {
          setSelectedTerritoryId(terrList[0].id);
        }
      } catch (err) {
        console.error('Failed to load master filters:', err);
      }
    }
    loadMaster();
  }, [token]);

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
        showToast('Gagal memuat peta tracking: ' + err.message);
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* 1. Header & Filter Bar */}
      <div
        style={{
          backgroundColor: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: '12px',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: '1.25rem',
              fontWeight: '700',
              color: '#f8fafc',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
            }}
          >
            <Navigation size={22} color="#0284c7" />
            <span>Field Map & Route Tracking</span>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: '600',
                color: '#38bdf8',
                backgroundColor: 'rgba(2, 132, 199, 0.15)',
                padding: '0.15rem 0.55rem',
                borderRadius: '6px',
                border: '1px solid rgba(56, 189, 248, 0.3)',
              }}
            >
              Geofence Audit
            </span>
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
            Visualisasi rute terencana, status realisasi kunjungan harian, dan audit radius GPS.
          </p>
        </div>

        {/* Filter Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {/* Territory Select */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Layers size={15} color="#64748b" />
            <select
              value={selectedTerritoryId}
              onChange={(e) => setSelectedTerritoryId(e.target.value)}
              style={{
                backgroundColor: '#1e293b',
                color: '#f8fafc',
                border: '1px solid #334155',
                borderRadius: '8px',
                padding: '0.45rem 0.75rem',
                fontSize: '0.82rem',
                fontWeight: '500',
                cursor: 'pointer',
              }}
            >
              <option value="">Semua Wilayah</option>
              {territories.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {/* Sales Rep Select */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <User size={15} color="#64748b" />
            <select
              value={selectedSalesRepId}
              onChange={(e) => setSelectedSalesRepId(e.target.value)}
              style={{
                backgroundColor: '#1e293b',
                color: '#f8fafc',
                border: '1px solid #334155',
                borderRadius: '8px',
                padding: '0.45rem 0.75rem',
                fontSize: '0.82rem',
                fontWeight: '500',
                cursor: 'pointer',
                minWidth: '160px',
              }}
            >
              {filteredReps.length === 0 ? (
                <option value="">Tidak ada sales rep</option>
              ) : (
                filteredReps.map((r) => {
                  const id = r.id || r.StaffID;
                  const name = r.name || r.Name;
                  return (
                    <option key={id} value={id}>
                      {name}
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
                backgroundColor: '#1e293b',
                color: '#f8fafc',
                border: '1px solid #334155',
                borderRadius: '8px',
                padding: '0.42rem 0.75rem',
                fontSize: '0.82rem',
                fontWeight: '500',
              }}
            />
          </div>

          {/* Geofence Threshold */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#1e293b',
              padding: '0.3rem 0.6rem',
              borderRadius: '8px',
              border: '1px solid #334155',
            }}
            title="Toleransi radius jarak check-in sales dari titik toko"
          >
            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Radius:</span>
            <select
              value={geofenceThreshold}
              onChange={(e) => setGeofenceThreshold(Number(e.target.value))}
              style={{
                backgroundColor: 'transparent',
                color: '#38bdf8',
                border: 'none',
                fontSize: '0.82rem',
                fontWeight: '700',
                cursor: 'pointer',
              }}
            >
              <option value={50} style={{ background: '#1e293b' }}>50m</option>
              <option value={100} style={{ background: '#1e293b' }}>100m</option>
              <option value={200} style={{ background: '#1e293b' }}>200m</option>
              <option value={500} style={{ background: '#1e293b' }}>500m</option>
            </select>
          </div>

          {/* Refresh Button */}
          <button
            onClick={fetchTracking}
            disabled={loading}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '0.45rem 0.9rem',
              fontSize: '0.82rem',
              fontWeight: '600',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.7 : 1,
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>{loading ? 'Memuat...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* 2. KPI Summary Ribbon */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.85rem',
        }}
      >
        {/* Total Stores in Route */}
        <div
          style={{
            backgroundColor: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: '10px',
            padding: '1rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: '600' }}>
              TARGET TOKO
            </span>
            <MapPin size={16} color="#38bdf8" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#f8fafc', marginTop: '0.35rem' }}>
            {summary.total_stores} <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Outlet</span>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
            Jadwal rute hari ini
          </div>
        </div>

        {/* Visited / Completed */}
        <div
          style={{
            backgroundColor: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: '10px',
            padding: '1rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: '600' }}>
              SELESAI DIKUNJUNGI
            </span>
            <CheckCircle2 size={16} color="#10b981" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#10b981', marginTop: '0.35rem' }}>
            {summary.visited_stores} <span style={{ fontSize: '0.85rem', color: '#64748b' }}>/ {summary.total_stores}</span>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#10b981', marginTop: '0.2rem' }}>
            {summary.compliance_rate_percent}% Terpenuhi
          </div>
        </div>

        {/* In Progress & Pending */}
        <div
          style={{
            backgroundColor: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: '10px',
            padding: '1rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: '600' }}>
              STATUS PROGRES
            </span>
            <Clock size={16} color="#f59e0b" />
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: '700', color: '#f8fafc', marginTop: '0.35rem' }}>
            <span style={{ color: '#f59e0b' }}>{summary.in_progress_stores} Aktif</span>{' '}
            <span style={{ color: '#64748b' }}>•</span>{' '}
            <span style={{ color: '#94a3b8' }}>{summary.pending_stores} Antre</span>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
            Kunjungan sedang & belum
          </div>
        </div>

        {/* Geofence Violations */}
        <div
          style={{
            backgroundColor: summary.geofence_violations_count > 0 ? 'rgba(239, 68, 68, 0.08)' : '#0f172a',
            border: summary.geofence_violations_count > 0 ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid #1e293b',
            borderRadius: '10px',
            padding: '1rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', color: summary.geofence_violations_count > 0 ? '#f87171' : '#94a3b8', fontWeight: '600' }}>
              PELANGGARAN RADIUS
            </span>
            <AlertTriangle size={16} color={summary.geofence_violations_count > 0 ? '#ef4444' : '#64748b'} />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: '800', color: summary.geofence_violations_count > 0 ? '#ef4444' : '#10b981', marginTop: '0.35rem' }}>
            {summary.geofence_violations_count}{' '}
            <span style={{ fontSize: '0.85rem', color: summary.geofence_violations_count > 0 ? '#ef4444' : '#64748b' }}>
              Lokasi
            </span>
          </div>
          <div style={{ fontSize: '0.72rem', color: summary.geofence_violations_count > 0 ? '#ef4444' : '#10b981', marginTop: '0.2rem' }}>
            {summary.geofence_violations_count > 0
              ? `Check-in di luar radius > ${geofenceThreshold}m`
              : 'Semua check-in valid dalam radius'}
          </div>
        </div>

        {/* Estimated Route Distance */}
        <div
          style={{
            backgroundColor: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: '10px',
            padding: '1rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: '600' }}>
              ESTIMASI JARAK
            </span>
            <TrendingUp size={16} color="#818cf8" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#f8fafc', marginTop: '0.35rem' }}>
            {summary.total_estimated_km} <span style={{ fontSize: '0.85rem', color: '#64748b' }}>km</span>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
            Total panjang jalur kunjungan
          </div>
        </div>
      </div>

      {/* 3. Main Workspace: Map Canvas + Timeline Sidebar */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 340px',
          gap: '1rem',
          minHeight: '600px',
        }}
      >
        {/* Left: Leaflet Interactive Map */}
        <div
          style={{
            backgroundColor: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: '12px',
            overflow: 'hidden',
            position: 'relative',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
            minHeight: '600px',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {stores.length === 0 && !loading && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: 'rgba(15, 23, 42, 0.85)',
                zIndex: 1000,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#94a3b8',
                gap: '0.75rem',
              }}
            >
              <MapPinOff size={42} color="#64748b" />
              <div style={{ fontSize: '1rem', fontWeight: '600', color: '#f8fafc' }}>
                Tidak Ada Data Rute Kunjungan
              </div>
              <div style={{ fontSize: '0.82rem', maxWidth: '300px', textAlign: 'center' }}>
                Sales rep belum memiliki jadwal toko atau koordinat belum terisi pada tanggal ini.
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
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              backdropFilter: 'blur(8px)',
              border: '1px solid #334155',
              borderRadius: '8px',
              padding: '0.65rem 0.85rem',
              fontSize: '0.75rem',
              color: '#e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.35rem',
              boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
            }}
          >
            <div style={{ fontWeight: '700', color: '#94a3b8', marginBottom: '0.15rem' }}>
              LEGENDA PETA
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#10b981' }}></span>
              <span>Selesai (Dalam Radius)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#ef4444' }}></span>
              <span>Check-in Di Luar Radius ({`>`}{geofenceThreshold}m)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#f59e0b' }}></span>
              <span>Sedang Kunjungan (Aktif)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#64748b' }}></span>
              <span>Belum Dikunjungi (Pending)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ width: '12px', height: '3px', backgroundColor: '#0284c7' }}></span>
              <span>Jalur Rute Kunjungan</span>
            </div>
          </div>

          <MapContainer
            center={defaultCenter}
            zoom={13}
            style={{ width: '100%', height: '100%', minHeight: '600px', flex: 1 }}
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

              const isSelected = selectedStoreId === item.store_id;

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
                        fillOpacity: 0.1,
                        weight: 1,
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
                          <div style={{ fontSize: '0.8rem', color: '#0f172a' }}>
                            <strong>Titik Check-in Sales</strong>
                            <div style={{ marginTop: '0.2rem', color: '#64748b' }}>
                              Selisih: <strong>{item.distance_meters} meter</strong> dari toko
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
                          weight: 1.5,
                          dashArray: '3, 3',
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
                              backgroundColor: '#e2e8f0',
                              color: '#475569',
                              fontSize: '0.7rem',
                              fontWeight: '800',
                              padding: '0.1rem 0.4rem',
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
                                ? '✓ Kunjungan Valid'
                                : '⚠️ DI LUAR RADIUS'
                              : item.status === 'in_progress'
                              ? 'Sedang Kunjungan'
                              : 'Belum Dikunjungi'}
                          </span>
                        </div>

                        <div style={{ fontWeight: '700', fontSize: '0.92rem', marginTop: '0.35rem' }}>
                          {item.store_name}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.15rem' }}>
                          {item.address || 'Alamat tidak tersedia'}
                        </div>

                        <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '0.5rem 0' }} />

                        {item.status === 'completed' ? (
                          <div style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <div>
                              Check-in:{' '}
                              <strong>
                                {item.checkin_time ? new Date(item.checkin_time).toLocaleTimeString('id-ID') : '-'}
                              </strong>
                            </div>
                            <div>
                              Durasi:{' '}
                              <strong>{item.duration_minutes || 0} menit</strong>
                            </div>
                            <div
                              style={{
                                color: item.is_geofence_valid ? '#059669' : '#dc2626',
                                fontWeight: '700',
                                marginTop: '0.2rem',
                              }}
                            >
                              Jarak Check-in: {item.distance_meters} meter ({item.is_geofence_valid ? 'Dalam Radius' : `Melebihi ${geofenceThreshold}m`})
                            </div>
                          </div>
                        ) : item.status === 'in_progress' ? (
                          <div style={{ fontSize: '0.75rem', color: '#d97706' }}>
                            Mulai check-in:{' '}
                            <strong>
                              {item.checkin_time ? new Date(item.checkin_time).toLocaleTimeString('id-ID') : '-'}
                            </strong>
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            Menunggu kedatangan sales rep.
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
            backgroundColor: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: '12px',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
          }}
        >
          {/* Timeline Header */}
          <div
            style={{
              padding: '1rem',
              borderBottom: '1px solid #1e293b',
              backgroundColor: '#1e293b',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: '700', color: '#f8fafc', fontSize: '0.88rem' }}>
                Urutan Rute ({stores.length})
              </div>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: '700',
                  color: '#38bdf8',
                  backgroundColor: 'rgba(56, 189, 248, 0.1)',
                  padding: '0.15rem 0.5rem',
                  borderRadius: '4px',
                }}
              >
                {trackingData?.sales_rep?.name || 'Sales Rep'}
              </span>
            </div>

            {/* Quick search input */}
            <input
              type="text"
              placeholder="Cari toko di rute..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                marginTop: '0.65rem',
                backgroundColor: '#0f172a',
                border: '1px solid #334155',
                borderRadius: '6px',
                padding: '0.4rem 0.65rem',
                fontSize: '0.78rem',
                color: '#f8fafc',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Timeline List Scrollable */}
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '0.65rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
              maxHeight: '520px',
            }}
          >
            {visibleStores.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#64748b', fontSize: '0.8rem', padding: '2rem 1rem' }}>
                Tidak ada toko yang cocok.
              </div>
            ) : (
              visibleStores.map((item) => {
                const isSelected = selectedStoreId === item.store_id;

                let statusBadgeBg = '#334155';
                let statusBadgeText = '#94a3b8';
                let statusLabel = 'Pending';

                if (item.status === 'completed') {
                  if (item.is_geofence_valid) {
                    statusBadgeBg = 'rgba(16, 185, 129, 0.15)';
                    statusBadgeText = '#10b981';
                    statusLabel = 'Selesai';
                  } else {
                    statusBadgeBg = 'rgba(239, 68, 68, 0.15)';
                    statusBadgeText = '#ef4444';
                    statusLabel = `Bocor ${item.distance_meters}m`;
                  }
                } else if (item.status === 'in_progress') {
                  statusBadgeBg = 'rgba(245, 158, 11, 0.15)';
                  statusBadgeText = '#f59e0b';
                  statusLabel = 'Proses';
                }

                return (
                  <div
                    key={item.store_id}
                    onClick={() => setSelectedStoreId(item.store_id)}
                    style={{
                      backgroundColor: isSelected ? 'rgba(2, 132, 199, 0.12)' : '#1e293b',
                      border: isSelected ? '1px solid #0284c7' : '1px solid #334155',
                      borderRadius: '8px',
                      padding: '0.65rem 0.75rem',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.25rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <span
                          style={{
                            width: '20px',
                            height: '20px',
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
                            fontSize: '0.68rem',
                            fontWeight: '800',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {item.sequence}
                        </span>
                        <span
                          style={{
                            fontSize: '0.84rem',
                            fontWeight: '700',
                            color: isSelected ? '#38bdf8' : '#f8fafc',
                          }}
                        >
                          {item.store_name}
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: '700',
                          padding: '0.1rem 0.45rem',
                          borderRadius: '4px',
                          backgroundColor: statusBadgeBg,
                          color: statusBadgeText,
                        }}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.74rem', color: '#94a3b8', paddingLeft: '1.7rem' }}>
                      {item.address || 'Alamat tidak tersedia'}
                    </div>

                    {item.status === 'completed' && (
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '0.7rem',
                          color: '#64748b',
                          paddingLeft: '1.7rem',
                          marginTop: '0.15rem',
                        }}
                      >
                        <span>
                          {item.checkin_time ? new Date(item.checkin_time).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'} ({item.duration_minutes || 0}m)
                        </span>
                        <span style={{ color: item.is_geofence_valid ? '#10b981' : '#ef4444', fontWeight: '600' }}>
                          Δ {item.distance_meters}m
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
