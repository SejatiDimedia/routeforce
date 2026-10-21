import React, { useState } from 'react';
import {
  Search,
  CheckCircle,
  Clock,
  Package,
  ChevronDown,
  ChevronUp,
  MapPin,
  CreditCard,
  Banknote,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  XCircle,
  History,
  AlertTriangle,
  ArrowRight,
  UserCheck,
  Bot,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { formatCurrency, formatNumber } from '../services/dashboardLogic.js';
import { getOrderAuditTrail, regenerateInvoice } from '../services/api.js';

export default function OrderApprovalTable({
  orders = [],
  stores = [],
  onApprove,
  onReject,
  approvingId,
  currentUserRole = 'supervisor',
  token,
}) {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'pending' | 'tier2_queue' | 'confirmed' | 'rejected' | 'unpaid'
  const [expandedId, setExpandedId] = useState(null);

  // Modal State for Reject & Approval
  const [rejectModalOrder, setRejectModalOrder] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [approveModalOrder, setApproveModalOrder] = useState(null);
  const [approvalReason, setApprovalReason] = useState('');

  // Cache for Audit Trail logs
  const [auditTrails, setAuditTrails] = useState({});
  const [loadingAudit, setLoadingAudit] = useState({});

  const isOwner = currentUserRole === 'owner';

  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const tier2QueueCount = orders.filter(
    (o) => o.current_approval_level === 'PENDING_OWNER' || (o.status === 'pending' && o.approval_tier === 'TIER_2_OWNER')
  ).length;
  const unpaidCount = orders.filter((o) => o.payment_status === 'unpaid' || o.payment_status === 'partial').length;
  const confirmedCount = orders.filter((o) => o.status === 'confirmed').length;
  const rejectedCount = orders.filter((o) => o.status === 'cancelled').length;

  const fetchAuditTrail = async (orderId) => {
    if (auditTrails[orderId] || !token) return;
    setLoadingAudit((prev) => ({ ...prev, [orderId]: true }));
    try {
      const data = await getOrderAuditTrail(orderId, token);
      if (data && data.entries) {
        setAuditTrails((prev) => ({ ...prev, [orderId]: data.entries }));
      }
    } catch (err) {
      console.warn('Failed to fetch audit trail for order:', orderId, err);
    } finally {
      setLoadingAudit((prev) => ({ ...prev, [orderId]: false }));
    }
  };

  const toggleExpand = (id) => {
    const nextId = expandedId === id ? null : id;
    setExpandedId(nextId);
    if (nextId) {
      fetchAuditTrail(nextId);
    }
  };

  const [downloadingId, setDownloadingId] = useState(null);
  const [regeneratingId, setRegeneratingId] = useState(null);

  const handleDownloadInvoice = async (orderId) => {
    setDownloadingId(orderId);
    try {
      const res = await fetch(`/api/v1/orders/${encodeURIComponent(orderId)}/invoice/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        alert('Invoice PDF is still being generated or not found.');
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `INV-${orderId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Failed to download invoice:', e);
      alert('Failed to download invoice PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleRegenerateInvoice = async (orderId) => {
    if (regeneratingId === orderId) return;
    if (!window.confirm(`Are you sure you want to re-generate the official PDF invoice for order ${orderId}?`)) {
      return;
    }
    setRegeneratingId(orderId);
    try {
      await regenerateInvoice(orderId, token);
      alert('Invoice re-generation requested. The PDF document is being re-built asynchronously.');
      // Refresh audit trail if expanded
      if (expandedId === orderId) {
        setAuditTrails((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
        setTimeout(() => fetchAuditTrail(orderId), 1500);
      }
    } catch (err) {
      console.error('Failed to regenerate invoice:', err);
      alert(err.message || 'Failed to request invoice re-generation');
    } finally {
      setRegeneratingId(null);
    }
  };

  const filteredOrders = orders.filter((ord) => {
    // Status filter
    if (filterStatus === 'pending' && ord.status !== 'pending') return false;
    if (filterStatus === 'tier2_queue') {
      const isTier2Pending = ord.current_approval_level === 'PENDING_OWNER' || (ord.status === 'pending' && ord.approval_tier === 'TIER_2_OWNER');
      if (!isTier2Pending) return false;
    }
    if (filterStatus === 'confirmed' && ord.status !== 'confirmed') return false;
    if (filterStatus === 'rejected' && ord.status !== 'cancelled') return false;
    if (filterStatus === 'unpaid' && ord.payment_status === 'paid') return false;

    // Search filter
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchId = ord.id?.toLowerCase().includes(q);
      const storeObj = stores.find((s) => s.id === ord.store_id);
      const storeName = ord.store_name || storeObj?.name || '';
      const matchStore = (storeName || ord.store_id || '').toLowerCase().includes(q);
      const matchChannel = (ord.channel || '').toLowerCase().includes(q);
      if (!matchId && !matchStore && !matchChannel) return false;
    }
    return true;
  });

  const handleConfirmApproval = () => {
    if (!approveModalOrder) return;
    onApprove(approveModalOrder.id, approvalReason);
    setApproveModalOrder(null);
    setApprovalReason('');
  };

  const handleConfirmRejection = () => {
    if (!rejectModalOrder || !rejectionReason.trim()) return;
    if (onReject) {
      onReject(rejectModalOrder.id, rejectionReason.trim());
    }
    setRejectModalOrder(null);
    setRejectionReason('');
  };

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        border: '1px solid #e2e8f0',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
      }}
    >
      {/* Table Controls & Filter Bar */}
      <div
        style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          backgroundColor: '#fafbfc',
        }}
      >
        {/* Status Filter Pills */}
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          <button
            onClick={() => setFilterStatus('all')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'all' ? '#0284c7' : '#e2e8f0',
              backgroundColor: filterStatus === 'all' ? '#0284c7' : '#ffffff',
              color: filterStatus === 'all' ? '#ffffff' : '#64748b',
              fontSize: '0.8rem',
              fontWeight: '600',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
            }}
          >
            All ({formatNumber(orders.length)})
          </button>

          <button
            onClick={() => setFilterStatus('pending')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'pending' ? '#d97706' : '#e2e8f0',
              backgroundColor: filterStatus === 'pending' ? '#d97706' : '#ffffff',
              color: filterStatus === 'pending' ? '#ffffff' : '#64748b',
              fontSize: '0.8rem',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
            }}
          >
            <Clock size={13} />
            <span>Needs Review ({formatNumber(pendingCount)})</span>
          </button>

          <button
            onClick={() => setFilterStatus('tier2_queue')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'tier2_queue' ? '#7c3aed' : '#e2e8f0',
              backgroundColor: filterStatus === 'tier2_queue' ? '#7c3aed' : '#ffffff',
              color: filterStatus === 'tier2_queue' ? '#ffffff' : '#64748b',
              fontSize: '0.8rem',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
            }}
          >
            <ShieldCheck size={13} />
            <span>Tier-2 Owner Queue ({formatNumber(tier2QueueCount)})</span>
          </button>

          <button
            onClick={() => setFilterStatus('confirmed')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'confirmed' ? '#059669' : '#e2e8f0',
              backgroundColor: filterStatus === 'confirmed' ? '#059669' : '#ffffff',
              color: filterStatus === 'confirmed' ? '#ffffff' : '#64748b',
              fontSize: '0.8rem',
              fontWeight: '600',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
            }}
          >
            Confirmed ({formatNumber(confirmedCount)})
          </button>

          <button
            onClick={() => setFilterStatus('rejected')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'rejected' ? '#e11d48' : '#e2e8f0',
              backgroundColor: filterStatus === 'rejected' ? '#e11d48' : '#ffffff',
              color: filterStatus === 'rejected' ? '#ffffff' : '#64748b',
              fontSize: '0.8rem',
              fontWeight: '600',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
            }}
          >
            Rejected ({formatNumber(rejectedCount)})
          </button>
        </div>

        {/* Search Input */}
        <div style={{ position: 'relative', width: '280px' }}>
          <Search
            size={15}
            color="#64748b"
            style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            placeholder="Search Order ID or Store..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '0.45rem 0.75rem 0.45rem 2rem',
              fontSize: '0.82rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>
      </div>

      {/* Main Ledger Table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>Order ID & Store</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>Channel & Date</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>Total Amount</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>Governance Tier</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>Approval Status</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', textAlign: 'right', whiteSpace: 'nowrap' }}>Workflow Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#64748b' }}>
                  <Package size={32} color="#cbd5e1" style={{ margin: '0 auto 0.75rem', display: 'block' }} />
                  <div style={{ fontWeight: '600', color: '#0f172a' }}>No orders match the selected filter</div>
                  <div style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                    Try adjusting your search terms or changing the status filter above.
                  </div>
                </td>
              </tr>
            ) : (
              filteredOrders.map((ord) => {
                const isPending = ord.status === 'pending';
                const isConfirmed = ord.status === 'confirmed';
                const isRejected = ord.status === 'cancelled';
                const isExpanded = expandedId === ord.id;
                const isPaid = ord.payment_status === 'paid';
                const isPartial = ord.payment_status === 'partial';

                // Tier evaluation
                const tier = ord.approval_tier || (Number(ord.total_amount || 0) > 50000000 ? 'TIER_2_OWNER' : Number(ord.total_amount || 0) >= 10000000 ? 'TIER_1_SUPERVISOR' : 'AUTO');
                const level = ord.current_approval_level || (isConfirmed ? 'APPROVED' : isRejected ? 'REJECTED' : 'PENDING_SUPERVISOR');

                const isTier2 = tier === 'TIER_2_OWNER';
                const isAwaitingOwner = level === 'PENDING_OWNER';
                const isAwaitingSupervisor = level === 'PENDING_SUPERVISOR';

                const formattedDate = ord.created_at
                  ? new Date(ord.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
                  : '-';

                return (
                  <React.Fragment key={ord.id}>
                    <tr
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: isExpanded ? '#f8fafc' : isAwaitingOwner ? '#faf5ff' : 'transparent',
                        transition: 'background-color 0.15s ease',
                      }}
                    >
                      {/* Order ID & Store */}
                      <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <button
                            onClick={() => toggleExpand(ord.id)}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: '2px',
                              cursor: 'pointer',
                              color: '#64748b',
                              display: 'flex',
                              alignItems: 'center',
                            }}
                            title="Expand order details & audit trail"
                          >
                            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                          </button>
                          <div>
                            <span style={{ fontFamily: 'monospace', fontWeight: '700', color: '#0284c7', fontSize: '0.88rem' }}>
                              {ord.id}
                            </span>
                            <div style={{ fontWeight: '600', color: '#0f172a', fontSize: '0.83rem', marginTop: '0.15rem' }}>
                              {ord.store_name || `Store #${ord.store_id?.substring(0, 8)}`}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Channel & Date */}
                      <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: '600',
                            backgroundColor: ord.channel === 'field_visit' ? '#f1f5f9' : '#e0f2fe',
                            color: ord.channel === 'field_visit' ? '#475569' : '#0369a1',
                            padding: '0.15rem 0.5rem',
                            borderRadius: '4px',
                            textTransform: 'capitalize',
                          }}
                        >
                          {ord.channel === 'field_visit' ? 'Field Visit' : ord.channel}
                        </span>
                        <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
                          {formattedDate}
                        </div>
                      </td>

                      {/* Total Amount */}
                      <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                        <span style={{ fontWeight: '800', color: '#0f172a', fontSize: '0.92rem' }}>
                          {formatCurrency(ord.total_amount)}
                        </span>
                      </td>

                      {/* Governance Tier */}
                      <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                        {tier === 'TIER_2_OWNER' ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              fontSize: '0.73rem',
                              fontWeight: '700',
                              padding: '0.2rem 0.55rem',
                              borderRadius: '6px',
                              backgroundColor: '#f5f3ff',
                              color: '#6d28d9',
                              border: '1px solid #ddd6fe',
                            }}
                          >
                            <ShieldCheck size={12} />
                            Tier 2 (&gt; Rp 50M • Owner)
                          </span>
                        ) : tier === 'TIER_1_SUPERVISOR' ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              fontSize: '0.73rem',
                              fontWeight: '700',
                              padding: '0.2rem 0.55rem',
                              borderRadius: '6px',
                              backgroundColor: '#eff6ff',
                              color: '#1d4ed8',
                              border: '1px solid #bfdbfe',
                            }}
                          >
                            <UserCheck size={12} />
                            Tier 1 (Supervisor)
                          </span>
                        ) : (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              fontSize: '0.73rem',
                              fontWeight: '700',
                              padding: '0.2rem 0.55rem',
                              borderRadius: '6px',
                              backgroundColor: '#ecfdf5',
                              color: '#047857',
                              border: '1px solid #a7f3d0',
                            }}
                          >
                            <Bot size={12} />
                            Auto-Approve (&lt; Rp 10M)
                          </span>
                        )}
                      </td>

                      {/* Approval Status */}
                      <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                          {isConfirmed ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                fontSize: '0.74rem',
                                fontWeight: '700',
                                padding: '0.18rem 0.55rem',
                                borderRadius: '9999px',
                                width: 'fit-content',
                                backgroundColor: '#ecfdf5',
                                color: '#059669',
                                border: '1px solid #a7f3d0',
                              }}
                            >
                              <CheckCircle size={11} />
                              Confirmed
                            </span>
                          ) : isRejected ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                fontSize: '0.74rem',
                                fontWeight: '700',
                                padding: '0.18rem 0.55rem',
                                borderRadius: '9999px',
                                width: 'fit-content',
                                backgroundColor: '#fff1f2',
                                color: '#e11d48',
                                border: '1px solid #fecdd3',
                              }}
                            >
                              <XCircle size={11} />
                              Rejected
                            </span>
                          ) : isAwaitingOwner ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                fontSize: '0.74rem',
                                fontWeight: '700',
                                padding: '0.18rem 0.55rem',
                                borderRadius: '9999px',
                                width: 'fit-content',
                                backgroundColor: '#faf5ff',
                                color: '#7c3aed',
                                border: '1px solid #e9d5ff',
                              }}
                            >
                              <ShieldAlert size={11} />
                              Awaiting Owner Sign-off
                            </span>
                          ) : (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                fontSize: '0.74rem',
                                fontWeight: '700',
                                padding: '0.18rem 0.55rem',
                                borderRadius: '9999px',
                                width: 'fit-content',
                                backgroundColor: '#fef3c7',
                                color: '#b45309',
                                border: '1px solid #fde68a',
                              }}
                            >
                              <Clock size={11} />
                              Pending Supervisor
                            </span>
                          )}

                          {/* Payment Collection Tag */}
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: '600',
                              padding: '0.1rem 0.4rem',
                              borderRadius: '4px',
                              width: 'fit-content',
                              backgroundColor: isPaid ? '#f0fdf4' : '#f8fafc',
                              color: isPaid ? '#16a34a' : '#64748b',
                              border: '1px solid #e2e8f0',
                            }}
                          >
                            {isPaid ? 'Invoice Paid' : isPartial ? 'Partial Paid' : 'Unpaid Invoice'}
                          </span>
                        </div>
                      </td>

                      {/* Workflow Actions */}
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {isPending ? (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.45rem' }}>
                            {/* Two-Eye principle handling */}
                            {isAwaitingOwner && !isOwner ? (
                              <span
                                style={{
                                  fontSize: '0.75rem',
                                  fontWeight: '600',
                                  color: '#7c3aed',
                                  backgroundColor: '#f5f3ff',
                                  padding: '0.35rem 0.65rem',
                                  borderRadius: '6px',
                                  border: '1px solid #ddd6fe',
                                }}
                              >
                                Escalated to Owner
                              </span>
                            ) : (
                              <button
                                onClick={() => setApproveModalOrder(ord)}
                                disabled={approvingId === ord.id}
                                style={{
                                  backgroundColor: isAwaitingOwner ? '#7c3aed' : isTier2 ? '#0284c7' : '#059669',
                                  color: '#ffffff',
                                  border: 'none',
                                  padding: '0.45rem 0.85rem',
                                  borderRadius: '6px',
                                  fontSize: '0.78rem',
                                  fontWeight: '700',
                                  cursor: approvingId === ord.id ? 'not-allowed' : 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  boxShadow: '0 1px 2px rgba(0, 0, 0, 0.08)',
                                  transition: 'all 0.15s ease',
                                }}
                              >
                                <CheckCircle size={13} />
                                <span>
                                  {approvingId === ord.id
                                    ? 'Processing...'
                                    : isAwaitingOwner
                                      ? 'Owner Sign-off'
                                      : isTier2
                                        ? 'Endorse to Owner'
                                        : 'Approve Order'}
                                </span>
                              </button>
                            )}

                            {/* Reject Button */}
                            <button
                              onClick={() => setRejectModalOrder(ord)}
                              disabled={approvingId === ord.id}
                              style={{
                                backgroundColor: '#ffffff',
                                color: '#e11d48',
                                border: '1px solid #fecdd3',
                                padding: '0.45rem 0.75rem',
                                borderRadius: '6px',
                                fontSize: '0.78rem',
                                fontWeight: '600',
                                cursor: approvingId === ord.id ? 'not-allowed' : 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              Reject...
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                            {isConfirmed && (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <button
                                  onClick={() => handleDownloadInvoice(ord.id)}
                                  disabled={downloadingId === ord.id}
                                  title="Download Official PDF Invoice"
                                  style={{
                                    backgroundColor: '#f0fdf4',
                                    color: '#16a34a',
                                    border: '1px solid #bbf7d0',
                                    padding: '0.35rem 0.65rem',
                                    borderRadius: '6px',
                                    fontSize: '0.78rem',
                                    fontWeight: '600',
                                    cursor: downloadingId === ord.id ? 'not-allowed' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.3rem',
                                    transition: 'all 0.15s ease',
                                  }}
                                >
                                  <FileText size={13} />
                                  <span>{downloadingId === ord.id ? 'Loading...' : 'Invoice'}</span>
                                </button>
                                <button
                                  onClick={() => handleRegenerateInvoice(ord.id)}
                                  disabled={regeneratingId === ord.id}
                                  title="Re-generate and overwrite invoice document"
                                  style={{
                                    backgroundColor: '#f8fafc',
                                    color: '#475569',
                                    border: '1px solid #cbd5e1',
                                    padding: '0.35rem 0.5rem',
                                    borderRadius: '6px',
                                    fontSize: '0.78rem',
                                    fontWeight: '600',
                                    cursor: regeneratingId === ord.id ? 'not-allowed' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.25rem',
                                    transition: 'all 0.15s ease',
                                  }}
                                >
                                  <RefreshCw size={12} className={regeneratingId === ord.id ? 'animate-spin' : ''} />
                                  <span>{regeneratingId === ord.id ? '...' : 'Regen'}</span>
                                </button>
                              </div>
                            )}

                            <button
                              onClick={() => toggleExpand(ord.id)}
                              style={{
                                backgroundColor: '#ffffff',
                                color: '#475569',
                                border: '1px solid #cbd5e1',
                                padding: '0.35rem 0.75rem',
                                borderRadius: '6px',
                                fontSize: '0.78rem',
                                fontWeight: '600',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                              }}
                            >
                              <History size={13} />
                              <span>{isExpanded ? 'Hide Details' : 'Audit Log'}</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>

                    {/* Expandable Order Detail & Audit Trail Timeline */}
                    {isExpanded && (
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                        <td colSpan={6} style={{ padding: '1.25rem 2rem' }}>
                          <div
                            style={{
                              backgroundColor: '#ffffff',
                              border: '1px solid #e2e8f0',
                              borderRadius: '8px',
                              padding: '1.25rem',
                              boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
                            }}
                          >
                            {/* Rejection notice if cancelled */}
                            {ord.rejection_reason && (
                              <div
                                style={{
                                  backgroundColor: '#fff1f2',
                                  border: '1px solid #fecdd3',
                                  borderRadius: '6px',
                                  padding: '0.75rem 1rem',
                                  marginBottom: '1.25rem',
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  gap: '0.5rem',
                                }}
                              >
                                <AlertTriangle size={16} color="#e11d48" style={{ marginTop: '2px', flexShrink: 0 }} />
                                <div>
                                  <div style={{ fontWeight: '700', fontSize: '0.82rem', color: '#9f1239' }}>
                                    Order Rejection Governance Notice
                                  </div>
                                  <div style={{ fontSize: '0.8rem', color: '#be123c', marginTop: '0.15rem' }}>
                                    {ord.rejection_reason}
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Section 1: Immutable Audit Trail Timeline */}
                            <div style={{ marginBottom: '1.5rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '1.25rem' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.85rem' }}>
                                <History size={16} color="#0284c7" />
                                <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: '700', color: '#0f172a' }}>
                                  Immutable Audit Trail & Governance History
                                </h4>
                              </div>

                              {loadingAudit[ord.id] ? (
                                <div style={{ fontSize: '0.8rem', color: '#64748b', padding: '0.75rem 0' }}>
                                  Loading cryptographic audit log...
                                </div>
                              ) : auditTrails[ord.id] && auditTrails[ord.id].length > 0 ? (
                                <div style={{ position: 'relative', paddingLeft: '1.5rem', marginTop: '0.75rem' }}>
                                  {/* Timeline Vertical Line */}
                                  <div
                                    style={{
                                      position: 'absolute',
                                      left: '7px',
                                      top: '6px',
                                      bottom: '6px',
                                      width: '2px',
                                      backgroundColor: '#e2e8f0',
                                    }}
                                  />

                                  {auditTrails[ord.id].map((entry, idx) => {
                                    const isAuto = entry.action === 'AUTO_APPROVED';
                                    const isEndorsed = entry.action === 'TIER1_ENDORSED';
                                    const isFullyApproved = entry.action === 'TIER1_APPROVED' || entry.action === 'TIER2_APPROVED';
                                    const isEntryRejected = entry.action === 'REJECTED';
                                    const isAiRisk = entry.action === 'AI_RISK_EVALUATED';

                                    const dotColor = isEntryRejected
                                      ? '#e11d48'
                                      : isFullyApproved || isAuto
                                        ? '#059669'
                                        : isEndorsed
                                          ? '#7c3aed'
                                          : isAiRisk
                                            ? '#0284c7'
                                            : '#64748b';

                                    return (
                                      <div key={entry.id || idx} style={{ position: 'relative', marginBottom: '1rem' }}>
                                        {/* Dot */}
                                        <div
                                          style={{
                                            position: 'absolute',
                                            left: '-1.5rem',
                                            top: '4px',
                                            width: '12px',
                                            height: '12px',
                                            borderRadius: '50%',
                                            backgroundColor: dotColor,
                                            border: '2px solid #ffffff',
                                            boxShadow: '0 0 0 1px #cbd5e1',
                                          }}
                                        />

                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                          <span style={{ fontWeight: '700', fontSize: '0.82rem', color: '#0f172a' }}>
                                            {entry.action.replace(/_/g, ' ')}
                                          </span>
                                          <span
                                            style={{
                                              fontSize: '0.68rem',
                                              fontWeight: '600',
                                              backgroundColor: '#f1f5f9',
                                              color: '#475569',
                                              padding: '0.1rem 0.4rem',
                                              borderRadius: '4px',
                                            }}
                                          >
                                            {entry.actor_name} ({entry.actor_role})
                                          </span>
                                          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                                            {new Date(entry.created_at).toLocaleString('en-US', {
                                              dateStyle: 'medium',
                                              timeStyle: 'short',
                                            })}
                                          </span>
                                        </div>

                                        {entry.reason && (
                                          <div
                                            style={{
                                              fontSize: '0.78rem',
                                              color: isEntryRejected ? '#b91c1c' : '#334155',
                                              backgroundColor: isEntryRejected ? '#fff1f2' : '#f8fafc',
                                              border: `1px solid ${isEntryRejected ? '#fecdd3' : '#f1f5f9'}`,
                                              borderRadius: '4px',
                                              padding: '0.4rem 0.6rem',
                                              marginTop: '0.35rem',
                                              lineHeight: 1.4,
                                            }}
                                          >
                                            {entry.reason}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic', padding: '0.5rem 0' }}>
                                  No audit trail records found for this transaction.
                                </div>
                              )}
                            </div>

                            {/* Section 2: SKU Item Details */}
                            <div style={{ marginBottom: '1.5rem' }}>
                              <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.88rem', fontWeight: '700', color: '#0f172a' }}>
                                Ordered Line Items ({ord.items ? ord.items.length : 0} SKUs)
                              </h4>
                              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                                <thead>
                                  <tr style={{ color: '#64748b', borderBottom: '1px solid #f1f5f9', textAlign: 'left' }}>
                                    <th style={{ padding: '0.45rem 0', fontWeight: '600' }}>Product</th>
                                    <th style={{ padding: '0.45rem 0', fontWeight: '600' }}>SKU</th>
                                    <th style={{ padding: '0.45rem 0', fontWeight: '600', textAlign: 'center' }}>Quantity</th>
                                    <th style={{ padding: '0.45rem 0', fontWeight: '600', textAlign: 'right' }}>Snapshot Price</th>
                                    <th style={{ padding: '0.45rem 0', fontWeight: '600', textAlign: 'right' }}>Subtotal</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {ord.items && ord.items.length > 0 ? (
                                    ord.items.map((it, idx) => (
                                      <tr key={it.id || idx} style={{ borderBottom: '1px solid #f8fafc' }}>
                                        <td style={{ padding: '0.6rem 0', fontWeight: '600', color: '#0f172a' }}>
                                          {it.product_name || `Product #${it.product_id?.substring(0, 8)}`}
                                        </td>
                                        <td style={{ padding: '0.6rem 0', color: '#64748b' }}>
                                          {it.product_sku || 'General SKU'}
                                        </td>
                                        <td style={{ padding: '0.6rem 0', textAlign: 'center', fontWeight: '700' }}>
                                          {formatNumber(it.qty)} units
                                        </td>
                                        <td style={{ padding: '0.6rem 0', textAlign: 'right', color: '#64748b' }}>
                                          {formatCurrency(it.price_at_order || 0)}
                                        </td>
                                        <td style={{ padding: '0.6rem 0', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>
                                          {formatCurrency(it.subtotal != null ? it.subtotal : (it.price_at_order || 0) * (it.qty || 1))}
                                        </td>
                                      </tr>
                                    ))
                                  ) : (
                                    <tr>
                                      <td colSpan={5} style={{ padding: '1rem 0', textAlign: 'center', color: '#94a3b8', fontStyle: 'italic' }}>
                                        No item details available.
                                      </td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>

                            {/* Section 3: Payment Settlement & Invoice */}
                            <div
                              style={{
                                backgroundColor: '#f8fafc',
                                borderRadius: '8px',
                                border: '1px solid #e2e8f0',
                                padding: '0.85rem 1.15rem',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: '0.75rem',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                <CreditCard size={15} color="#0284c7" />
                                <span style={{ fontWeight: '700', fontSize: '0.82rem', color: '#0f172a' }}>
                                  Invoice Settlement: {isPaid ? 'PAID IN FULL' : isPartial ? 'PARTIALLY COLLECTED' : 'AWAITING FIELD COLLECTION'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                                <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                                  Outstanding Receivable: <strong style={{ color: '#0f172a' }}>{formatCurrency(ord.total_amount)}</strong>
                                </div>
                                {isConfirmed && (
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <button
                                      onClick={() => handleDownloadInvoice(ord.id)}
                                      disabled={downloadingId === ord.id}
                                      style={{
                                        backgroundColor: '#16a34a',
                                        color: '#ffffff',
                                        border: 'none',
                                        padding: '0.35rem 0.65rem',
                                        borderRadius: '5px',
                                        fontSize: '0.75rem',
                                        fontWeight: '600',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem',
                                      }}
                                    >
                                      <FileText size={12} />
                                      <span>Download PDF</span>
                                    </button>
                                    <button
                                      onClick={() => handleRegenerateInvoice(ord.id)}
                                      disabled={regeneratingId === ord.id}
                                      title="Trigger background re-render of PDF Invoice"
                                      style={{
                                        backgroundColor: '#ffffff',
                                        color: '#334155',
                                        border: '1px solid #cbd5e1',
                                        padding: '0.35rem 0.65rem',
                                        borderRadius: '5px',
                                        fontSize: '0.75rem',
                                        fontWeight: '600',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem',
                                      }}
                                    >
                                      <RefreshCw size={12} className={regeneratingId === ord.id ? 'animate-spin' : ''} />
                                      <span>Regenerate</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Approval Confirmation Modal */}
      {approveModalOrder && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            backdropFilter: 'blur(2px)',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '1.75rem',
              maxWidth: '460px',
              width: '90%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
              border: '1px solid #e2e8f0',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <CheckCircle2 size={22} color="#059669" />
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: '#0f172a' }}>
                {approveModalOrder.current_approval_level === 'PENDING_OWNER'
                  ? 'Grant Tier-2 Executive Sign-off'
                  : approveModalOrder.approval_tier === 'TIER_2_OWNER'
                    ? 'Endorse Order to Owner (Tier-2)'
                    : 'Approve & Confirm Order'}
              </h3>
            </div>

            <p style={{ fontSize: '0.84rem', color: '#475569', lineHeight: 1.5, margin: '0 0 1rem 0' }}>
              You are authorizing order <strong style={{ color: '#0f172a' }}>{approveModalOrder.id}</strong> valued at{' '}
              <strong style={{ color: '#0f172a' }}>{formatCurrency(approveModalOrder.total_amount)}</strong>.
            </p>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '600', color: '#475569', marginBottom: '0.35rem' }}>
                Governance Audit Note (Optional)
              </label>
              <textarea
                rows={3}
                placeholder="e.g., Credit limit checked, store capacity confirmed for immediate delivery."
                value={approvalReason}
                onChange={(e) => setApprovalReason(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.6rem',
                  fontSize: '0.82rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                onClick={() => setApproveModalOrder(null)}
                style={{
                  backgroundColor: '#ffffff',
                  color: '#64748b',
                  border: '1px solid #cbd5e1',
                  padding: '0.5rem 1rem',
                  borderRadius: '6px',
                  fontSize: '0.82rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmApproval}
                style={{
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  padding: '0.5rem 1.1rem',
                  borderRadius: '6px',
                  fontSize: '0.82rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                Confirm Approval
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Compliance Modal */}
      {rejectModalOrder && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            backdropFilter: 'blur(2px)',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '1.75rem',
              maxWidth: '460px',
              width: '90%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
              border: '1px solid #e2e8f0',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <XCircle size={22} color="#e11d48" />
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: '#0f172a' }}>
                Reject Order (Compliance Requirement)
              </h3>
            </div>

            <p style={{ fontSize: '0.84rem', color: '#475569', lineHeight: 1.5, margin: '0 0 1rem 0' }}>
              Rejecting order <strong style={{ color: '#0f172a' }}>{rejectModalOrder.id}</strong> will cancel the order, release reserved warehouse inventory, and record an immutable audit log entry.
            </p>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '600', color: '#e11d48', marginBottom: '0.35rem' }}>
                Rejection Reason (Mandatory)*
              </label>
              <textarea
                rows={3}
                placeholder="e.g., Exceeded store 30-day credit limit, store requested cancellation, or physical capacity mismatch."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.6rem',
                  fontSize: '0.82rem',
                  borderRadius: '6px',
                  border: '1px solid #fca5a5',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                onClick={() => setRejectModalOrder(null)}
                style={{
                  backgroundColor: '#ffffff',
                  color: '#64748b',
                  border: '1px solid #cbd5e1',
                  padding: '0.5rem 1rem',
                  borderRadius: '6px',
                  fontSize: '0.82rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmRejection}
                disabled={!rejectionReason.trim()}
                style={{
                  backgroundColor: rejectionReason.trim() ? '#e11d48' : '#fda4af',
                  color: '#ffffff',
                  border: 'none',
                  padding: '0.5rem 1.1rem',
                  borderRadius: '6px',
                  fontSize: '0.82rem',
                  fontWeight: '700',
                  cursor: rejectionReason.trim() ? 'pointer' : 'not-allowed',
                }}
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
