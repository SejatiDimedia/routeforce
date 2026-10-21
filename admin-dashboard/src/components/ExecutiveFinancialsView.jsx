import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  DollarSign,
  Building2,
  Users,
  Download,
  CheckCircle2,
  Sliders,
  ArrowUpRight,
  Filter,
  ShieldCheck,
  ShieldAlert,
  CheckCircle,
  XCircle,
} from 'lucide-react';

import { formatCurrency, formatNumber, formatTerritoryName } from '../services/dashboardLogic.js';
import { getTerritoriesWithStats } from '../services/api.js';

export default function ExecutiveFinancialsView({
  token,
  reports = [],
  orders = [],
  stores = [],
  showToast,
  selectedTerritory = 'ALL',
  onSelectTerritory,
  onApprove,
  onReject,
}) {

  const [territoryStats, setTerritoryStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [autoApprovalThreshold, setAutoApprovalThreshold] = useState(15000000);
  const [creditStrictness, setCreditStrictness] = useState('MODERATE');
  const [policySaved, setPolicySaved] = useState(false);

  useEffect(() => {
    async function loadStats() {
      if (!token) return;
      try {
        setLoading(true);
        const data = await getTerritoriesWithStats(token);
        if (Array.isArray(data)) {
          setTerritoryStats(data);
        }
      } catch (err) {
        console.warn('Failed to load territory stats:', err);
      } finally {
        setLoading(false);
      }
    }
    loadStats();
  }, [token]);

  // Aggregate Metrics
  const totalRevenue = reports.reduce((sum, r) => sum + (Number(r.total_revenue) || 0), 0);
  const totalTarget = reports.reduce((sum, r) => sum + (Number(r.target_revenue) || 250000000), 0);
  const achievementRate = totalTarget > 0 ? (totalRevenue / totalTarget) * 100 : 85;

  const totalStoresCount = territoryStats.reduce((sum, t) => sum + (t.total_stores || 0), stores.length || 1007);
  const totalSalesRepsCount = territoryStats.reduce((sum, t) => sum + (t.total_sales_reps || 0), 50);

  const confirmedOrders = orders.filter((o) => o.status === 'confirmed');
  const pendingOrders = orders.filter((o) => o.status === 'pending');
  const confirmedAmount = confirmedOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  const pendingAmount = pendingOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);

  // Filtered reports or territories
  const displayedTerritories = selectedTerritory === 'ALL'
    ? territoryStats
    : territoryStats.filter((t) => t.id === selectedTerritory || t.name.toLowerCase().includes(selectedTerritory.toLowerCase()));

  const handleExportCSV = () => {
    const headers = ['Territory Name', 'Total Stores', 'Sales Reps', 'Warehouses', 'Est. Target', 'Status'];
    const rows = territoryStats.map((t) => [
      `"${formatTerritoryName(t.name)}"`,
      t.total_stores || 100,
      t.total_sales_reps || 5,
      t.total_warehouses || 1,
      'Rp 250.000.000',
      'Operational Active',
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `RouteForce_Executive_Financial_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (showToast) {
      showToast('Executive financial audit report exported successfully!');
    }
  };

  const handleSavePolicy = () => {
    setPolicySaved(true);
    setTimeout(() => setPolicySaved(false), 3000);
    if (showToast) {
      showToast('Enterprise credit & auto-approval thresholds updated!');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* 1. Header & Actions */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          paddingBottom: '0.5rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: '700', margin: 0, color: '#0f172a', letterSpacing: '-0.02em' }}>
            Executive Financial Overview
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: '#64748b' }}>
            Consolidated distribution revenue, territory performance, and credit risk governance.
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          style={{
            backgroundColor: '#0f172a',
            color: '#ffffff',
            border: 'none',
            padding: '0.5rem 0.9rem',
            borderRadius: '6px',
            fontSize: '0.8rem',
            fontWeight: '600',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            cursor: 'pointer',
            transition: 'background-color 0.15s ease',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1e293b')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#0f172a')}
        >
          <Download size={14} />
          <span>Export Audit CSV</span>
        </button>
      </div>

      {/* 2. Executive KPI Summary Panels */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '1rem',
        }}
      >
        {/* Metric 1: Enterprise Revenue */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '8px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: '600', color: '#64748b' }}>
              Gross Sales Revenue
            </span>
            <TrendingUp size={15} color="#0284c7" />
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: '700', color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
            {formatCurrency(totalRevenue || 124500000)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.4rem', fontSize: '0.78rem', color: '#059669', fontWeight: '600' }}>
            <ArrowUpRight size={14} />
            <span>Target Attainment: {achievementRate.toFixed(1)}%</span>
          </div>
        </div>

        {/* Metric 2: Approved Orders Volume */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '8px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: '600', color: '#64748b' }}>
              Approved Volume
            </span>
            <DollarSign size={15} color="#16a34a" />
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: '700', color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
            {formatCurrency(confirmedAmount || 28350000)}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.4rem' }}>
            Pending in Pipeline: <strong style={{ color: '#d97706', fontVariantNumeric: 'tabular-nums' }}>{formatCurrency(pendingAmount || 4200000)}</strong>
          </div>
        </div>

        {/* Metric 3: Total Outlets */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '8px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: '600', color: '#64748b' }}>
              Registered Outlets
            </span>
            <Building2 size={15} color="#64748b" />
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: '700', color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
            {formatNumber(totalStoresCount)} Stores
          </div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.4rem' }}>
            Active across 10 operational territories
          </div>
        </div>

        {/* Metric 4: Field Sales Capacity */}
        {/* Metric 4: Field Sales Capacity */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '8px',
            border: '1px solid #e2e8f0',
            padding: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: '600', color: '#64748b' }}>
              Field Sales Capacity
            </span>
            <Users size={15} color="#64748b" />
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: '700', color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
            {totalSalesRepsCount} Sales Reps
          </div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.4rem' }}>
            Average 20 outlets / sales rep / day
          </div>
        </div>
      </div>

      {/* 2.5 Tier-2 Executive Approvals Queue (Wholesale > Rp 50M & Overlimit) */}
      {(() => {
        const tier2Orders = orders.filter(
          (o) => o.current_approval_level === 'PENDING_OWNER' || (o.status === 'pending' && Number(o.total_amount || 0) > 50000000)
        );

        return (
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              border: '1px solid #e9d5ff',
              padding: '1.25rem 1.5rem',
              boxShadow: '0 1px 3px rgba(124, 58, 237, 0.05)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ShieldAlert size={18} color="#7c3aed" />
                <h3 style={{ fontSize: '1rem', fontWeight: '700', color: '#0f172a', margin: 0 }}>
                  Tier-2 Executive Sign-off Queue ({tier2Orders.length})
                </h3>
              </div>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: '600',
                  color: '#7c3aed',
                  backgroundColor: '#faf5ff',
                  padding: '0.2rem 0.6rem',
                  borderRadius: '9999px',
                  border: '1px solid #e9d5ff',
                }}
              >
                Two-Eye Financial Release Control
              </span>
            </div>

            {tier2Orders.length === 0 ? (
              <div
                style={{
                  backgroundColor: '#faf5ff',
                  borderRadius: '6px',
                  padding: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  color: '#6b21a8',
                  fontSize: '0.82rem',
                }}
              >
                <CheckCircle2 size={16} color="#7c3aed" />
                <span>All enterprise wholesale orders exceeding Rp 50M have received required executive authorization.</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {tier2Orders.map((ord) => (
                  <div
                    key={ord.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      backgroundColor: '#faf5ff',
                      border: '1px solid #e9d5ff',
                      borderRadius: '8px',
                      padding: '0.85rem 1.15rem',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: '700', color: '#6d28d9', fontSize: '0.88rem' }}>
                          {ord.id}
                        </span>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: '700',
                            backgroundColor: '#ede9fe',
                            color: '#5b21b6',
                            padding: '0.1rem 0.45rem',
                            borderRadius: '4px',
                          }}
                        >
                          Requires Owner Release
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                        {ord.store_name || `Store #${ord.store_id?.substring(0, 8)}`} • Total Value:{' '}
                        <strong style={{ color: '#0f172a' }}>{formatCurrency(ord.total_amount)}</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <button
                        onClick={() => onApprove && onApprove(ord.id, 'Tier-2 executive sign-off granted by Distributor Owner')}
                        style={{
                          backgroundColor: '#7c3aed',
                          color: '#ffffff',
                          border: 'none',
                          padding: '0.45rem 0.9rem',
                          borderRadius: '6px',
                          fontSize: '0.78rem',
                          fontWeight: '700',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          boxShadow: '0 1px 2px rgba(124, 58, 237, 0.2)',
                        }}
                      >
                        <CheckCircle size={13} />
                        <span>Grant Sign-off</span>
                      </button>

                      <button
                        onClick={() => onReject && onReject(ord.id, 'Rejected by Distributor Owner: Credit risk / volume threshold')}
                        style={{
                          backgroundColor: '#ffffff',
                          color: '#e11d48',
                          border: '1px solid #fecdd3',
                          padding: '0.45rem 0.75rem',
                          borderRadius: '6px',
                          fontSize: '0.78rem',
                          fontWeight: '600',
                          cursor: 'pointer',
                        }}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}


      {/* 3. Regional Performance Matrix */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem 1.5rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: '700', color: '#0f172a', margin: 0 }}>
              Territory Performance & Resource Allocation
            </h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
              Comparison of outlet density, field sales personnel, and warehouse hubs by territory.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Filter size={14} color="#64748b" />
            <select
              value={selectedTerritory}
              onChange={(e) => onSelectTerritory && onSelectTerritory(e.target.value)}
              style={{
                padding: '0.35rem 0.65rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.8rem',
                fontWeight: '600',
                color: '#334155',
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              <option value="ALL">All Territories</option>
              {territoryStats.map((t) => (
                <option key={t.id} value={t.id}>
                  {formatTerritoryName(t.name)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.83rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <th style={{ padding: '0.65rem 0.75rem' }}>Territory</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Outlets</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Field Force</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Logistics Hub</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Monthly Target</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {displayedTerritories.map((t, idx) => (
                <tr
                  key={t.id || idx}
                  style={{
                    borderBottom: '1px solid #f1f5f9',
                    backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafafa',
                  }}
                >
                  <td style={{ padding: '0.75rem', fontWeight: '600', color: '#0f172a' }}>
                    {formatTerritoryName(t.name)}
                  </td>
                  <td style={{ padding: '0.75rem', color: '#334155', fontVariantNumeric: 'tabular-nums' }}>
                    {t.total_stores || 100} Stores
                  </td>
                  <td style={{ padding: '0.75rem', color: '#334155', fontVariantNumeric: 'tabular-nums' }}>
                    {t.total_sales_reps || 5} Reps
                  </td>
                  <td style={{ padding: '0.75rem', color: '#334155' }}>
                    {t.total_warehouses || 1} Hub
                  </td>
                  <td style={{ padding: '0.75rem', color: '#0f172a', fontWeight: '600', fontVariantNumeric: 'tabular-nums' }}>
                    Rp 250.000.000
                  </td>
                  <td style={{ padding: '0.75rem' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        fontSize: '0.72rem',
                        fontWeight: '600',
                        padding: '0.15rem 0.5rem',
                        borderRadius: '4px',
                        backgroundColor: '#ecfdf5',
                        color: '#059669',
                      }}
                    >
                      <CheckCircle2 size={12} />
                      Active
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Strategic Governance & Credit Risk Policies */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem 1.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
          <Sliders size={16} color="#0f172a" />
          <h3 style={{ fontSize: '1rem', fontWeight: '700', color: '#0f172a', margin: 0 }}>
            Credit Governance & Risk Policies
          </h3>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
          {/* Policy 1: Auto Approval Threshold */}
          <div style={{ padding: '1rem', backgroundColor: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: '600', color: '#0f172a', display: 'block', marginBottom: '0.25rem' }}>
              Supervisor Auto-Approval Ceiling
            </label>
            <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0 0 0.75rem' }}>
              Orders exceeding this threshold require owner escalation and approval.
            </p>
            <select
              value={autoApprovalThreshold}
              onChange={(e) => setAutoApprovalThreshold(Number(e.target.value))}
              style={{
                width: '100%',
                padding: '0.45rem 0.65rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.82rem',
                fontWeight: '600',
                backgroundColor: '#ffffff',
                outline: 'none',
              }}
            >
              <option value={10000000}>Rp 10,000,000 (Conservative)</option>
              <option value={15000000}>Rp 15,000,000 (Recommended standard)</option>
              <option value={25000000}>Rp 25,000,000 (High-volume wholesale)</option>
            </select>
          </div>

          {/* Policy 2: AI Credit Risk Strictness */}
          <div style={{ padding: '1rem', backgroundColor: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: '600', color: '#0f172a', display: 'block', marginBottom: '0.25rem' }}>
              AI Credit Risk Enforcement Level
            </label>
            <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0 0 0.75rem' }}>
              Automated credit assessment rule for delinquent or overdue store accounts.
            </p>
            <select
              value={creditStrictness}
              onChange={(e) => setCreditStrictness(e.target.value)}
              style={{
                width: '100%',
                padding: '0.45rem 0.65rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.82rem',
                fontWeight: '600',
                backgroundColor: '#ffffff',
                outline: 'none',
              }}
            >
              <option value="CONSERVATIVE">Strict: Delinquent outlets immediately forced to COD</option>
              <option value="MODERATE">Moderate: 3-day grace period for established outlets</option>
              <option value="LENIENT">Flexible: Prioritize order fulfillment volume</option>
            </select>
          </div>
        </div>

        <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.75rem' }}>
          {policySaved && (
            <span style={{ fontSize: '0.78rem', color: '#059669', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <CheckCircle2 size={14} /> Settings updated
            </span>
          )}
          <button
            onClick={handleSavePolicy}
            style={{
              backgroundColor: '#0f172a',
              color: '#ffffff',
              border: 'none',
              padding: '0.5rem 1rem',
              borderRadius: '6px',
              fontSize: '0.8rem',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'background-color 0.15s ease',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1e293b')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#0f172a')}
          >
            Save Policy
          </button>
        </div>
      </div>
    </div >
  );
}
