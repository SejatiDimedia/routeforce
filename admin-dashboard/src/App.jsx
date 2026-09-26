import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar.jsx';
import Sidebar from './components/Sidebar.jsx';
import HeaderEntityCard from './components/HeaderEntityCard.jsx';
import RightMetricsColumn from './components/RightMetricsColumn.jsx';
import OrderApprovalTable from './components/OrderApprovalTable.jsx';
import TerritoryComparison from './components/TerritoryComparison.jsx';
import TopProductsWidget from './components/TopProductsWidget.jsx';
import { login, getTerritoryReports, getOrders, approveOrder } from './services/api.js';
import { calculateKPISummary } from './services/dashboardLogic.js';
import { AlertCircle, CheckCircle2, Lock, ArrowRight } from 'lucide-react';

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('rf_admin_token') || '');
  const [staff, setStaff] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('rf_admin_staff')) || null;
    } catch {
      return null;
    }
  });

  const [period, setPeriod] = useState('2026-09');
  const [activeNav, setActiveNav] = useState('orders'); // 'dashboard' | 'territory' | 'orders' | 'reports'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [approvingId, setApprovingId] = useState(null);

  // Data states
  const [reports, setReports] = useState([]);
  const [orders, setOrders] = useState([]);

  // Login form state
  const [email, setEmail] = useState('supervisor@routeforce.local');
  const [password, setPassword] = useState('Password123!');
  const [loginLoading, setLoginLoading] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const handleLoginSubmit = async (e) => {
    if (e) e.preventDefault();
    setLoginLoading(true);
    setError('');
    try {
      const res = await login(email, password);
      setToken(res.token);
      setStaff(res.staff);
      localStorage.setItem('rf_admin_token', res.token);
      localStorage.setItem('rf_admin_staff', JSON.stringify(res.staff));
      showToast(`Selamat datang, ${res.staff?.name || 'Staff'}!`);
    } catch (err) {
      setError(err.message || 'Login gagal. Periksa email & password.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    setToken('');
    setStaff(null);
    localStorage.removeItem('rf_admin_token');
    localStorage.removeItem('rf_admin_staff');
    setReports([]);
    setOrders([]);
  };

  const loadDashboardData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [reportsData, ordersData] = await Promise.all([
        getTerritoryReports(period, token).catch((e) => {
          console.warn('Reports load failed:', e);
          return { reports: [] };
        }),
        getOrders(token).catch((e) => {
          console.warn('Orders load failed:', e);
          return [];
        }),
      ]);

      setReports(reportsData.reports || []);
      setOrders(Array.isArray(ordersData) ? ordersData : []);
    } catch (err) {
      setError('Gagal memuat data dashboard: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, [token, period]);

  useEffect(() => {
    if (token) {
      loadDashboardData();
    }
  }, [token, loadDashboardData]);

  const handleApproveOrder = async (orderId) => {
    setApprovingId(orderId);
    setError('');
    try {
      await approveOrder(orderId, token);
      showToast(`Order ${orderId} berhasil di-approve (Status: Confirmed)!`);
      await loadDashboardData();
    } catch (err) {
      setError(`Gagal approve order ${orderId}: ${err.message}`);
    } finally {
      setApprovingId(null);
    }
  };

  // Find active territory report
  const selectedTerritoryReport = reports[1] || reports[0] || null;

  // Unauthenticated screen: Clean login card matching brand
  if (!token) {
    return (
      <div
        style={{
          minHeight: '100vh',
          backgroundColor: '#f1f5f9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            padding: '2.5rem',
            width: '100%',
            maxWidth: '440px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.05)',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
            <div
              style={{
                width: '54px',
                height: '54px',
                borderRadius: '12px',
                backgroundColor: '#0284c7',
                color: '#fff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.5rem',
                fontWeight: '800',
                marginBottom: '1rem',
                boxShadow: '0 4px 6px -1px rgba(2, 132, 199, 0.3)',
              }}
            >
              RF
            </div>
            <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '800', color: '#0f172a' }}>
              RouteForce SFA
            </h1>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Portal Manajemen & Persetujuan Order Distribusi
            </p>
          </div>

          {error && (
            <div
              style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#dc2626',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                fontSize: '0.85rem',
                marginBottom: '1.25rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <AlertCircle size={16} />
              {error}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#475569', fontWeight: '600', marginBottom: '0.35rem' }}>
                Email Akun
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.65rem 0.85rem',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  color: '#0f172a',
                  fontSize: '0.9rem',
                  boxSizing: 'border-box',
                  outline: 'none',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#475569', fontWeight: '600', marginBottom: '0.35rem' }}>
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.65rem 0.85rem',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  color: '#0f172a',
                  fontSize: '0.9rem',
                  boxSizing: 'border-box',
                  outline: 'none',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              style={{
                marginTop: '0.5rem',
                backgroundColor: '#0284c7',
                color: '#fff',
                border: 'none',
                padding: '0.75rem',
                borderRadius: '8px',
                fontSize: '0.9rem',
                fontWeight: '700',
                cursor: loginLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                boxShadow: '0 2px 4px rgba(2, 132, 199, 0.3)',
              }}
            >
              {loginLoading ? 'Memverifikasi...' : 'Masuk ke Dashboard'}
              <ArrowRight size={16} />
            </button>

            {/* Quick Demo Logins */}
            <div style={{ marginTop: '1.25rem', borderTop: '1px solid #e2e8f0', paddingTop: '1rem', textAlign: 'center' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.5rem' }}>
                Atau pilih role demo cepat:
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('supervisor@routeforce.local');
                    setPassword('Password123!');
                  }}
                  style={{
                    flex: 1,
                    backgroundColor: '#f0fdf4',
                    color: '#15803d',
                    border: '1px solid #bbf7d0',
                    padding: '0.45rem',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                  }}
                >
                  Supervisor Area
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('owner@routeforce.local');
                    setPassword('Password123!');
                  }}
                  style={{
                    flex: 1,
                    backgroundColor: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
                    padding: '0.45rem',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                  }}
                >
                  Owner Distributor
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#f4f6fa', // Matching clean canvas background of reference image
        color: '#0f172a',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      {/* 1. Deep Midnight Navy Top Navigation Bar */}
      <Navbar
        staff={staff}
        period={period}
        onPeriodChange={setPeriod}
        onRefresh={loadDashboardData}
        onLogout={handleLogout}
        loading={loading}
      />

      {/* Toast Alert */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: '2rem',
            right: '2rem',
            backgroundColor: '#059669',
            color: '#fff',
            padding: '0.75rem 1.25rem',
            borderRadius: '8px',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            zIndex: 100,
            fontSize: '0.88rem',
            fontWeight: '600',
          }}
        >
          <CheckCircle2 size={18} />
          {toast}
        </div>
      )}

      {/* Main Layout: Left Sidebar + Center Workspace */}
      <div style={{ display: 'flex', width: '100%' }}>
        {/* 2. Left Icon Rail Sidebar */}
        <Sidebar activeNav={activeNav} onSelectNav={setActiveNav} />

        {/* 3. Center Workspace */}
        <main
          style={{
            flex: 1,
            minWidth: 0,
            padding: '1.25rem 2rem 2.5rem',
            maxWidth: '1500px',
            margin: '0 auto',
          }}
        >
          {error && (
            <div
              style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#dc2626',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                fontSize: '0.85rem',
                marginBottom: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <AlertCircle size={16} />
              {error}
            </div>
          )}

          {/* 4. Top Entity Details Card with Chevron Ribbon Stepper */}
          <HeaderEntityCard
            selectedTerritory="Wilayah Bandung Timur"
            territoryReport={selectedTerritoryReport}
            staff={staff}
            period={period}
          />

          {/* 5. Lower Two-Column Workspace (Matching Reference Structure) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) 340px',
              gap: '1.5rem',
              alignItems: 'flex-start',
            }}
          >
            {/* Left Main Workspace Column */}
            <div>
              {activeNav === 'orders' && (
                <OrderApprovalTable
                  orders={orders}
                  onApprove={handleApproveOrder}
                  approvingId={approvingId}
                />
              )}

              {activeNav === 'territory' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <TerritoryComparison reports={reports} />
                  <TopProductsWidget reports={reports} />
                </div>
              )}

              {activeNav === 'dashboard' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <OrderApprovalTable
                    orders={orders}
                    onApprove={handleApproveOrder}
                    approvingId={approvingId}
                  />
                  <TerritoryComparison reports={reports} />
                </div>
              )}

              {activeNav === 'reports' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <TopProductsWidget reports={reports} />
                  <TerritoryComparison reports={reports} />
                </div>
              )}

              {activeNav === 'inventory' && (
                <div
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    padding: '2rem',
                    textAlign: 'center',
                  }}
                >
                  <h3 style={{ margin: '0 0 0.5rem', color: '#0f172a' }}>Gudang Utama Bandung Timur</h3>
                  <p style={{ color: '#64748b', fontSize: '0.85rem' }}>
                    Status stok terintegrasi dengan <code>inventory-service</code> via Redis atomic reservation lock.
                  </p>
                </div>
              )}

              {activeNav === 'notes' && (
                <OrderApprovalTable
                  orders={orders}
                  onApprove={handleApproveOrder}
                  approvingId={approvingId}
                />
              )}
            </div>

            {/* Right Metrics Column (Stack of Cards matching reference) */}
            <div>
              <RightMetricsColumn reports={reports} orders={orders} />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
