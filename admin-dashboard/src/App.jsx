import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar.jsx';
import KPISummary from './components/KPISummary.jsx';
import TerritoryComparison from './components/TerritoryComparison.jsx';
import TopProductsWidget from './components/TopProductsWidget.jsx';
import OrderApprovalTable from './components/OrderApprovalTable.jsx';
import { login, getTerritoryReports, getOrders, approveOrder } from './services/api.js';
import { calculateKPISummary } from './services/dashboardLogic.js';
import { Lock, Shield, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react';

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
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'orders'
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
      // Reload both orders and reports so analytics reflect confirmed status
      await loadDashboardData();
    } catch (err) {
      setError(`Gagal approve order ${orderId}: ${err.message}`);
    } finally {
      setApprovingId(null);
    }
  };

  const summary = calculateKPISummary(reports, orders);

  // If not logged in, render Supervisor/Owner Login screen
  if (!token) {
    return (
      <div style={{
        minHeight: '100vh',
        backgroundColor: '#0f172a',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}>
        <div style={{
          backgroundColor: '#1e293b',
          border: '1px solid #334155',
          borderRadius: '12px',
          padding: '2.5rem',
          width: '100%',
          maxWidth: '440px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
        }}>
          <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
            <div style={{
              width: '52px',
              height: '52px',
              borderRadius: '12px',
              backgroundColor: '#2563eb',
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
              fontWeight: '700',
              marginBottom: '1rem',
            }}>
              RF
            </div>
            <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '700', color: '#f8fafc' }}>
              RouteForce Admin
            </h1>
            <p style={{ margin: '0.4rem 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
              Portal Manajemen & Laporan Wilayah (Desktop)
            </p>
          </div>

          {error && (
            <div style={{
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.2)',
              color: '#f87171',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
              fontSize: '0.85rem',
              marginBottom: '1.5rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}>
              <AlertCircle size={16} />
              {error}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.35rem' }}>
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
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '6px',
                  color: '#f8fafc',
                  fontSize: '0.9rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.35rem' }}>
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
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '6px',
                  color: '#f8fafc',
                  fontSize: '0.9rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              style={{
                marginTop: '0.5rem',
                backgroundColor: '#2563eb',
                color: '#fff',
                border: 'none',
                padding: '0.75rem',
                borderRadius: '6px',
                fontSize: '0.9rem',
                fontWeight: '600',
                cursor: loginLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
              }}
            >
              {loginLoading ? 'Memverifikasi...' : 'Masuk ke Dashboard'}
              <ArrowRight size={16} />
            </button>

            {/* Quick Demo Logins */}
            <div style={{ marginTop: '1.25rem', borderTop: '1px solid #334155', paddingTop: '1rem', textAlign: 'center' }}>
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
                    backgroundColor: '#1e293b',
                    color: '#38bdf8',
                    border: '1px solid #334155',
                    padding: '0.4rem',
                    borderRadius: '4px',
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                  }}
                >
                  Supervisor
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('owner@routeforce.local');
                    setPassword('Password123!');
                  }}
                  style={{
                    flex: 1,
                    backgroundColor: '#1e293b',
                    color: '#a855f7',
                    border: '1px solid #334155',
                    padding: '0.4rem',
                    borderRadius: '4px',
                    fontSize: '0.75rem',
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
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#0b1120',
      color: '#f8fafc',
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      <Navbar
        staff={staff}
        period={period}
        onPeriodChange={setPeriod}
        onRefresh={loadDashboardData}
        onLogout={handleLogout}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        loading={loading}
      />

      {/* Toast Alert */}
      {toast && (
        <div style={{
          position: 'fixed',
          bottom: '2rem',
          right: '2rem',
          backgroundColor: '#10b981',
          color: '#fff',
          padding: '0.75rem 1.25rem',
          borderRadius: '8px',
          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.4)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          zIndex: 100,
          fontSize: '0.9rem',
          fontWeight: '500',
        }}>
          <CheckCircle2 size={18} />
          {toast}
        </div>
      )}

      <main style={{ maxWidth: '1400px', margin: '0 auto', padding: '1.75rem' }}>
        {error && (
          <div style={{
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.2)',
            color: '#f87171',
            borderRadius: '8px',
            padding: '0.75rem 1rem',
            fontSize: '0.85rem',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}>
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        {/* Top KPI Cards */}
        <KPISummary
          summary={summary}
          onFilterPending={() => setActiveTab('orders')}
        />

        {/* Tab 1: Overview & Territory Analytics */}
        {activeTab === 'overview' && (
          <>
            <TerritoryComparison reports={reports} />
            <TopProductsWidget reports={reports} />
          </>
        )}

        {/* Tab 2: Orders & Approval Table */}
        {activeTab === 'orders' && (
          <OrderApprovalTable
            orders={orders}
            onApprove={handleApproveOrder}
            approvingId={approvingId}
          />
        )}
      </main>
    </div>
  );
}
