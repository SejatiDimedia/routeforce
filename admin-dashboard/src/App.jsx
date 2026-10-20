import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar.jsx';
import BrandLogo from './components/BrandLogo.jsx';
import MetricRibbon from './components/MetricRibbon.jsx';
import OrderApprovalTable from './components/OrderApprovalTable.jsx';
import ReportsView from './components/ReportsView.jsx';
import StoreDirectoryView from './components/StoreDirectoryView.jsx';
import WarehouseView from './components/WarehouseView.jsx';
import ProductCatalogView from './components/ProductCatalogView.jsx';
import FieldMapView from './components/FieldMapView.jsx';
import { login, getTerritoryReports, getOrders, getStores, approveOrder } from './services/api.js';
import { calculateKPISummary, formatNumber } from './services/dashboardLogic.js';
import { AlertCircle, CheckCircle2, ShoppingBag, BarChart2, Store, Warehouse, Package, MapPin } from 'lucide-react';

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
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'reports' | 'stores' | 'warehouse'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [approvingId, setApprovingId] = useState(null);

  // Data states
  const [reports, setReports] = useState([]);
  const [orders, setOrders] = useState([]);
  const [stores, setStores] = useState([]);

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
      showToast(`Welcome, ${res.staff?.name || 'Staff'}!`);
    } catch (err) {
      setError(err.message || 'Login failed. Please check your email & password.');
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
      const [reportsData, ordersData, storesData] = await Promise.all([
        getTerritoryReports(period, token).catch((e) => {
          console.warn('Reports load failed:', e);
          return { reports: [] };
        }),
        getOrders(token).catch((e) => {
          console.warn('Orders load failed:', e);
          return [];
        }),
        getStores(token).catch((e) => {
          console.warn('Stores load failed:', e);
          return [];
        }),
      ]);

      setReports(reportsData.reports || []);
      setOrders(Array.isArray(ordersData) ? ordersData : []);
      setStores(Array.isArray(storesData) ? storesData : []);
    } catch (err) {
      setError('Failed to load dashboard data: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, [token, period]);

  useEffect(() => {
    if (token) {
      loadDashboardData();
    }
  }, [token, loadDashboardData]);

  const handleManualSync = async () => {
    setLoading(true);
    await loadDashboardData();
    showToast('Server transactional data synchronization updated successfully!');
  };

  const handleApproveOrder = async (orderId) => {
    setApprovingId(orderId);
    setError('');
    try {
      await approveOrder(orderId, token);
      showToast(`Order ${orderId} approved successfully (Status: Confirmed)!`);
      await loadDashboardData();
    } catch (err) {
      setError(`Failed to approve order ${orderId}: ${err.message}`);
    } finally {
      setApprovingId(null);
    }
  };

  const summary = calculateKPISummary(reports, orders);
  const pendingCount = orders.filter((o) => o.status === 'pending').length;

  // Unauthenticated screen
  if (!token) {
    return (
      <div
        style={{
          minHeight: '100vh',
          backgroundColor: '#f8fafc',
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
            <BrandLogo variant="vertical" size={56} subtitle="Distribution Order Management & Approval Console" />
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
                Account Email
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
                boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
              }}
            >
              {loginLoading ? 'Verifying...' : 'Sign In to Dashboard'}
            </button>

            {/* Quick Demo Logins */}
            <div style={{ marginTop: '1.25rem', borderTop: '1px solid #e2e8f0', paddingTop: '1rem', textAlign: 'center' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '0.5rem' }}>
                Or select quick demo role:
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
                    backgroundColor: '#eff6ff',
                    color: '#0284c7',
                    border: '1px solid #bfdbfe',
                    padding: '0.45rem',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  Area Supervisor
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('owner@routeforce.local');
                    setPassword('Password123!');
                  }}
                  style={{
                    flex: 1,
                    backgroundColor: '#f8fafc',
                    color: '#475569',
                    border: '1px solid #e2e8f0',
                    padding: '0.45rem',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  Distributor Owner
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
        backgroundColor: '#f8fafc',
        color: '#0f172a',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      {/* 1. Enterprise Top Navigation Bar */}
      <Navbar
        staff={staff}
        period={period}
        onPeriodChange={setPeriod}
        onRefresh={handleManualSync}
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
            boxShadow: '0 10px 20px -3px rgba(0, 0, 0, 0.15)',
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

      {/* Main Workspace */}
      <main
        style={{
          maxWidth: '1720px',
          width: '100%',
          boxSizing: 'border-box',
          margin: '0 auto',
          padding: '1.75rem 2rem 3rem',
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

        {/* 2. Operational KPI Metric Ribbon */}
        <MetricRibbon
          summary={summary}
          onFilterPending={() => setActiveTab('orders')}
        />

        {/* 3. Primary Section Navigation Tabs */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            borderBottom: '1px solid #e2e8f0',
            marginBottom: '1.5rem',
          }}
        >
          <button
            onClick={() => setActiveTab('orders')}
            style={{
              padding: '0.65rem 1rem',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'orders' ? '2.5px solid #0284c7' : '2.5px solid transparent',
              color: activeTab === 'orders' ? '#0284c7' : '#64748b',
              fontWeight: '700',
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <ShoppingBag size={17} />
            <span>Order Approvals</span>
            {pendingCount > 0 && (
              <span
                style={{
                  backgroundColor: activeTab === 'orders' ? '#eff6ff' : '#f1f5f9',
                  color: '#0284c7',
                  fontSize: '0.7rem',
                  padding: '0.1rem 0.45rem',
                  borderRadius: '9999px',
                  fontWeight: '800',
                }}
              >
                {formatNumber(pendingCount)}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('reports')}
            style={{
              padding: '0.65rem 1rem',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'reports' ? '2.5px solid #0284c7' : '2.5px solid transparent',
              color: activeTab === 'reports' ? '#0284c7' : '#64748b',
              fontWeight: '700',
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <BarChart2 size={17} />
            <span>Territory & Product Reports</span>
          </button>

          <button
            onClick={() => setActiveTab('stores')}
            style={{
              padding: '0.65rem 1rem',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'stores' ? '2.5px solid #0284c7' : '2.5px solid transparent',
              color: activeTab === 'stores' ? '#0284c7' : '#64748b',
              fontWeight: '700',
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <Store size={17} />
            <span>Outlets & Field Routes</span>
          </button>

          <button
            onClick={() => setActiveTab('products')}
            style={{
              padding: '0.65rem 1rem',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'products' ? '2.5px solid #0284c7' : '2.5px solid transparent',
              color: activeTab === 'products' ? '#0284c7' : '#64748b',
              fontWeight: '700',
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <Package size={17} />
            <span>Product Catalog</span>
          </button>

          <button
            onClick={() => setActiveTab('warehouse')}
            style={{
              padding: '0.65rem 1rem',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'warehouse' ? '2.5px solid #0284c7' : '2.5px solid transparent',
              color: activeTab === 'warehouse' ? '#0284c7' : '#64748b',
              fontWeight: '700',
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <Warehouse size={17} />
            <span>Warehouse & Stock</span>
          </button>

          <button
            onClick={() => setActiveTab('fieldmap')}
            style={{
              padding: '0.65rem 1rem',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'fieldmap' ? '2.5px solid #0284c7' : '2.5px solid transparent',
              color: activeTab === 'fieldmap' ? '#0284c7' : '#64748b',
              fontWeight: '700',
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <MapPin size={17} />
            <span>Field Map & Routes</span>
          </button>
        </div>

        {/* 4. Tab Content Views */}
        <div>
          {activeTab === 'orders' && (
            <OrderApprovalTable
              orders={orders}
              stores={stores}
              onApprove={handleApproveOrder}
              approvingId={approvingId}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView reports={reports} />
          )}

          {activeTab === 'stores' && (
            <StoreDirectoryView
              stores={stores}
              token={token}
              onRefresh={loadDashboardData}
              showToast={showToast}
            />
          )}

          {activeTab === 'products' && (
            <ProductCatalogView
              token={token}
              showToast={showToast}
            />
          )}

          {activeTab === 'warehouse' && (
            <WarehouseView
              token={token}
              showToast={showToast}
            />
          )}

          {activeTab === 'fieldmap' && (
            <FieldMapView
              token={token}
              showToast={showToast}
            />
          )}
        </div>

        {/* Enterprise Brand Footer */}
        <footer
          style={{
            marginTop: '3.5rem',
            paddingTop: '1.25rem',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.75rem',
            color: '#64748b',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div>
            <strong style={{ color: '#334155' }}>RouteForce Console</strong> v1.0 Production Edition : High-Velocity FMCG Distribution SFA
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span>Real-time GPS Tracking &bull; Offline Reconciliation</span>
            <span>&copy; {new Date().getFullYear()} RouteForce Technologies</span>
          </div>
        </footer>
      </main>
    </div>
  );
}
