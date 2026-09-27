import React, { useState } from 'react';
import {
  Search,
  CheckCircle,
  Clock,
  Package,
  ChevronDown,
  ChevronUp,
  MapPin,
  ExternalLink,
  CreditCard,
  Banknote,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function OrderApprovalTable({
  orders = [],
  stores = [],
  onApprove,
  approvingId,
  onCollectPayment,
}) {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'pending' | 'confirmed' | 'high_value' | 'unpaid' | 'paid'
  const [expandedId, setExpandedId] = useState(null);

  // Payment form states per order
  const [paymentAmounts, setPaymentAmounts] = useState({});
  const [paymentMethods, setPaymentMethods] = useState({});
  const [payingOrderId, setPayingOrderId] = useState(null);

  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const unpaidCount = orders.filter((o) => o.payment_status === 'unpaid' || o.payment_status === 'partial').length;
  const highValueCount = orders.filter((o) => Number(o.total_amount || 0) >= 100000).length;

  const filteredOrders = orders.filter((ord) => {
    // Status filter
    if (filterStatus === 'pending' && ord.status !== 'pending') return false;
    if (filterStatus === 'confirmed' && ord.status !== 'confirmed') return false;
    if (filterStatus === 'high_value' && Number(ord.total_amount || 0) < 100000) return false;
    if (filterStatus === 'unpaid' && ord.payment_status === 'paid') return false;
    if (filterStatus === 'paid' && ord.payment_status !== 'paid') return false;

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

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const handlePaymentSubmit = async (ord) => {
    if (!onCollectPayment) return;
    const amount = Number(paymentAmounts[ord.id] || ord.total_amount || 0);
    const method = paymentMethods[ord.id] || 'cash';
    const idempotencyKey = `pay-${ord.id}-${Date.now()}`;

    setPayingOrderId(ord.id);
    try {
      await onCollectPayment(ord.id, amount, method, idempotencyKey);
    } finally {
      setPayingOrderId(null);
    }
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
            All ({orders.length})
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
            <span>Needs Approval ({pendingCount})</span>
          </button>

          <button
            onClick={() => setFilterStatus('unpaid')}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '6px',
              border: '1px solid',
              borderColor: filterStatus === 'unpaid' ? '#e11d48' : '#e2e8f0',
              backgroundColor: filterStatus === 'unpaid' ? '#e11d48' : '#ffffff',
              color: filterStatus === 'unpaid' ? '#ffffff' : '#64748b',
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
            <CreditCard size={13} />
            <span>Unpaid Invoices ({unpaidCount})</span>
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
            Confirmed
          </button>
        </div>

        {/* Search Input */}
        <div style={{ position: 'relative', width: '280px' }}>
          <Search
            size={15}
            color="#94a3b8"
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
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>Order ID (ULID)</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>Customer Outlet</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>Channel</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>Transaction Time</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>Total Amount</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>Status & Invoice</th>
              <th style={{ padding: '0.85rem 1.25rem', fontWeight: '700', textAlign: 'right', whiteSpace: 'nowrap' }}>Supervisor Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#64748b' }}>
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
                const isHighValue = Number(ord.total_amount || 0) >= 100000;
                const isExpanded = expandedId === ord.id;
                const isPaid = ord.payment_status === 'paid';
                const isPartial = ord.payment_status === 'partial';

                const formattedDate = ord.created_at
                  ? new Date(ord.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
                  : '-';
                const storeObj = stores.find((s) => s.id === ord.store_id);
                const storeDisplay = ord.store_name || storeObj?.name || ord.store_id;
                const storeAddress = storeObj?.address || 'Bandung, West Java';

                return (
                  <React.Fragment key={ord.id}>
                    <tr
                      style={{
                        borderBottom: '1px solid #e2e8f0',
                        backgroundColor: isExpanded ? '#f8fafc' : isPending ? '#fffdf7' : '#ffffff',
                        transition: 'background-color 0.15s ease',
                      }}
                    >
                      {/* Order ID */}
                      <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <button
                            onClick={() => toggleExpand(ord.id)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#64748b',
                              cursor: 'pointer',
                              padding: '2px',
                              display: 'flex',
                              alignItems: 'center',
                            }}
                          >
                            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                          </button>
                          <code style={{ fontFamily: 'monospace', fontWeight: '700', color: '#0284c7', fontSize: '0.82rem' }}>
                            {ord.id}
                          </code>
                        </div>
                      </td>

                      {/* Store */}
                      <td style={{ padding: '1rem 1.25rem', minWidth: '220px' }}>
                        <div style={{ fontWeight: '700', color: '#0f172a' }}>{storeDisplay}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{storeAddress}</div>
                        {ord.sales_rep_name && (
                          <div style={{ fontSize: '0.72rem', color: '#0284c7', marginTop: '2px', fontWeight: '500', whiteSpace: 'nowrap' }}>
                            Rep: {ord.sales_rep_name}
                          </div>
                        )}
                      </td>

                      {/* Channel */}
                      <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: '600',
                            padding: '0.2rem 0.55rem',
                            borderRadius: '4px',
                            backgroundColor: ord.channel === 'field_visit' ? '#eff6ff' : '#f5f3ff',
                            color: ord.channel === 'field_visit' ? '#0284c7' : '#7c3aed',
                            whiteSpace: 'nowrap',
                            display: 'inline-block',
                          }}
                        >
                          {ord.channel === 'field_visit' ? 'Sales Visit' : 'Store Self-Order'}
                        </span>
                      </td>

                      {/* Time */}
                      <td style={{ padding: '1rem 1.25rem', color: '#64748b', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                        {formattedDate}
                      </td>

                      {/* Amount */}
                      <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'nowrap' }}>
                          <span style={{ fontWeight: '800', color: '#0f172a', fontSize: '0.92rem', whiteSpace: 'nowrap' }}>
                            {formatCurrency(ord.total_amount)}
                          </span>
                          {isHighValue && (
                            <span
                              style={{
                                fontSize: '0.65rem',
                                fontWeight: '700',
                                backgroundColor: '#fee2e2',
                                color: '#b91c1c',
                                padding: '0.12rem 0.4rem',
                                borderRadius: '4px',
                                whiteSpace: 'nowrap',
                                flexShrink: 0,
                                display: 'inline-block',
                              }}
                            >
                              High Value
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Status Order & Tagihan */}
                      <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', alignItems: 'flex-start' }}>
                          {/* Order Status */}
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              fontSize: '0.74rem',
                              fontWeight: '700',
                              padding: '0.2rem 0.6rem',
                              borderRadius: '9999px',
                              width: 'fit-content',
                              whiteSpace: 'nowrap',
                              backgroundColor: isPending ? '#fef3c7' : '#ecfdf5',
                              color: isPending ? '#b45309' : '#059669',
                              border: `1px solid ${isPending ? '#fde68a' : '#a7f3d0'}`,
                            }}
                          >
                            {isPending ? <Clock size={11} style={{ flexShrink: 0 }} /> : <CheckCircle size={11} style={{ flexShrink: 0 }} />}
                            <span style={{ whiteSpace: 'nowrap' }}>{isPending ? 'Needs Approval' : 'Confirmed'}</span>
                          </span>

                          {/* Payment Collection Status */}
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              fontSize: '0.7rem',
                              fontWeight: '700',
                              padding: '0.15rem 0.5rem',
                              borderRadius: '4px',
                              width: 'fit-content',
                              whiteSpace: 'nowrap',
                              backgroundColor: isPaid ? '#ecfdf5' : isPartial ? '#eff6ff' : '#f8fafc',
                              color: isPaid ? '#059669' : isPartial ? '#0284c7' : '#64748b',
                              border: `1px solid ${isPaid ? '#a7f3d0' : isPartial ? '#bfdbfe' : '#e2e8f0'}`,
                            }}
                          >
                            <CreditCard size={11} style={{ flexShrink: 0 }} />
                            <span style={{ whiteSpace: 'nowrap' }}>{isPaid ? 'Paid' : isPartial ? 'Partial' : 'Unpaid'}</span>
                          </span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {isPending ? (
                          <button
                            onClick={() => onApprove(ord.id)}
                            disabled={approvingId === ord.id}
                            style={{
                              backgroundColor: '#0284c7',
                              color: '#ffffff',
                              border: 'none',
                              padding: '0.45rem 0.9rem',
                              borderRadius: '6px',
                              fontSize: '0.8rem',
                              fontWeight: '700',
                              cursor: approvingId === ord.id ? 'not-allowed' : 'pointer',
                              boxShadow: '0 1px 2px rgba(2, 132, 199, 0.3)',
                              whiteSpace: 'nowrap',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {approvingId === ord.id ? 'Processing...' : 'Approve Order'}
                          </button>
                        ) : (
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
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {isExpanded ? 'Hide Details' : 'View Details'}
                          </button>
                        )}
                      </td>
                    </tr>

                    {/* Expandable Order Detail Drawer / Sub-row */}
                    {isExpanded && (
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                        <td colSpan={7} style={{ padding: '1.25rem 2rem' }}>
                          <div
                            style={{
                              backgroundColor: '#ffffff',
                              border: '1px solid #e2e8f0',
                              borderRadius: '8px',
                              padding: '1.25rem',
                              boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
                              <div>
                                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '700', color: '#0f172a' }}>
                                  SKU Details & Price Snapshot ({ord.items ? ord.items.length : 0} Items)
                                </h4>
                                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                                  Stock is allocated and secured at East Bandung Central Warehouse.
                                </div>
                              </div>

                              {isPending && (
                                <button
                                  onClick={() => onApprove(ord.id)}
                                  disabled={approvingId === ord.id}
                                  style={{
                                    backgroundColor: '#059669',
                                    color: '#ffffff',
                                    border: 'none',
                                    padding: '0.5rem 1.1rem',
                                    borderRadius: '6px',
                                    fontSize: '0.82rem',
                                    fontWeight: '700',
                                    cursor: approvingId === ord.id ? 'not-allowed' : 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                  }}
                                >
                                  <CheckCircle size={15} />
                                  <span>{approvingId === ord.id ? 'Processing...' : 'Approve & Release to Warehouse'}</span>
                                </button>
                              )}
                            </div>

                            {/* Items table */}
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', marginBottom: '1.5rem' }}>
                              <thead>
                                <tr style={{ color: '#64748b', borderBottom: '1px solid #f1f5f9', textAlign: 'left' }}>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600' }}>Product</th>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600' }}>SKU / Category</th>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600', textAlign: 'center' }}>Quantity</th>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600', textAlign: 'right' }}>Snapshot Price</th>
                                  <th style={{ padding: '0.5rem 0', fontWeight: '600', textAlign: 'right' }}>Subtotal</th>
                                </tr>
                              </thead>
                              <tbody>
                                {ord.items && ord.items.length > 0 ? (
                                  ord.items.map((it, idx) => (
                                    <tr key={it.id || idx} style={{ borderBottom: '1px solid #f8fafc' }}>
                                      <td style={{ padding: '0.65rem 0', fontWeight: '600', color: '#0f172a' }}>
                                        {it.product_name || `Product #${it.product_id?.substring(0, 8)}`}
                                      </td>
                                      <td style={{ padding: '0.65rem 0', color: '#64748b' }}>
                                        {it.product_sku || 'Groceries'}
                                      </td>
                                      <td style={{ padding: '0.65rem 0', textAlign: 'center', fontWeight: '700' }}>
                                        {it.qty} units
                                      </td>
                                      <td style={{ padding: '0.65rem 0', textAlign: 'right', color: '#64748b' }}>
                                        {formatCurrency(it.price_at_order || 0)}
                                      </td>
                                      <td style={{ padding: '0.65rem 0', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>
                                        {formatCurrency(it.subtotal != null ? it.subtotal : (it.price_at_order || 0) * (it.qty || 1))}
                                      </td>
                                    </tr>
                                  ))
                                ) : (
                                  <tr>
                                    <td colSpan={5} style={{ padding: '1.25rem 0', textAlign: 'center', color: '#64748b', fontStyle: 'italic' }}>
                                      No product item details for this order.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>

                            {/* Payment Settlement & Collection Section (Phase 8) */}
                            <div
                              style={{
                                backgroundColor: '#f8fafc',
                                borderRadius: '8px',
                                border: '1px solid #e2e8f0',
                                padding: '1rem 1.25rem',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                  <CreditCard size={16} color="#0284c7" />
                                  <span style={{ fontWeight: '700', fontSize: '0.85rem', color: '#0f172a' }}>
                                    Payment Collection & Invoice Settlement Status
                                  </span>
                                </div>
                                <span
                                  style={{
                                    fontSize: '0.72rem',
                                    fontWeight: '700',
                                    padding: '0.15rem 0.5rem',
                                    borderRadius: '4px',
                                    backgroundColor: isPaid ? '#ecfdf5' : isPartial ? '#eff6ff' : '#f1f5f9',
                                    color: isPaid ? '#059669' : isPartial ? '#0284c7' : '#64748b',
                                    border: `1px solid ${isPaid ? '#a7f3d0' : isPartial ? '#bfdbfe' : '#e2e8f0'}`,
                                  }}
                                >
                                  {isPaid ? 'Paid' : isPartial ? 'Partial' : 'Unpaid'}
                                </span>
                              </div>

                              {isPaid ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#059669', fontSize: '0.8rem', fontWeight: '600' }}>
                                  <CheckCircle2 size={16} />
                                  <span>This order invoice has been PAID in full.</span>
                                </div>
                              ) : (
                                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', marginTop: '0.5rem' }}>
                                  <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                                    Total Due: <strong style={{ color: '#0f172a' }}>{formatCurrency(ord.total_amount)}</strong>
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Amount (Rp):</span>
                                    <input
                                      type="number"
                                      placeholder={String(ord.total_amount)}
                                      value={paymentAmounts[ord.id] != null ? paymentAmounts[ord.id] : ord.total_amount}
                                      onChange={(e) => setPaymentAmounts({ ...paymentAmounts, [ord.id]: e.target.value })}
                                      style={{
                                        width: '120px',
                                        padding: '0.35rem 0.5rem',
                                        fontSize: '0.8rem',
                                        borderRadius: '6px',
                                        border: '1px solid #cbd5e1',
                                      }}
                                    />
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Method:</span>
                                    <select
                                      value={paymentMethods[ord.id] || 'cash'}
                                      onChange={(e) => setPaymentMethods({ ...paymentMethods, [ord.id]: e.target.value })}
                                      style={{
                                        padding: '0.35rem 0.5rem',
                                        fontSize: '0.8rem',
                                        borderRadius: '6px',
                                        border: '1px solid #cbd5e1',
                                        backgroundColor: '#ffffff',
                                      }}
                                    >
                                      <option value="cash">Cash</option>
                                      <option value="transfer">Bank Transfer</option>
                                      <option value="qris">QRIS</option>
                                    </select>
                                  </div>

                                  <button
                                    onClick={() => handlePaymentSubmit(ord)}
                                    disabled={payingOrderId === ord.id}
                                    style={{
                                      backgroundColor: '#0284c7',
                                      color: '#ffffff',
                                      border: 'none',
                                      padding: '0.4rem 0.85rem',
                                      borderRadius: '6px',
                                      fontSize: '0.8rem',
                                      fontWeight: '700',
                                      cursor: payingOrderId === ord.id ? 'not-allowed' : 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.35rem',
                                    }}
                                  >
                                    <Banknote size={14} />
                                    <span>{payingOrderId === ord.id ? 'Processing...' : 'Collect Payment'}</span>
                                  </button>
                                </div>
                              )}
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
    </div>
  );
}
