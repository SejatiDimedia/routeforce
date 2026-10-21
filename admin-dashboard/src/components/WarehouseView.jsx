import React, { useState, useEffect, useMemo } from 'react';
import { Warehouse, CheckCircle2, ShieldCheck, RefreshCw, Plus, Search, AlertTriangle, XCircle, ArrowUpRight, X, Save, AlertCircle } from 'lucide-react';
import { formatCurrency, formatNumber, formatTerritoryName } from '../services/dashboardLogic.js';
import { getWarehouses, getWarehouseStocks, adjustWarehouseStock } from '../services/api.js';

export default function WarehouseView({
  token = '',
  showToast = () => {},
  isOwner = false,
  effectiveTerritory = 'ALL',
}) {
  const [warehouses, setWarehouses] = useState([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [stocks, setStocks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [stockStatusFilter, setStockStatusFilter] = useState('');

  // Modal State
  const [adjustingStock, setAdjustingStock] = useState(null);
  const [adjustFormData, setAdjustFormData] = useState({
    deltaQty: 50,
    type: 'in', // 'in' or 'adjustment'
    reason: 'Supplier Inbound Restock',
  });
  const [adjustLoading, setAdjustLoading] = useState(false);
  const [adjustError, setAdjustError] = useState('');

  // 1. Fetch Warehouses
  useEffect(() => {
    if (!token) return;
    let isMounted = true;

    async function loadWarehouses() {
      try {
        const whs = await getWarehouses(token);
        if (isMounted && Array.isArray(whs) && whs.length > 0) {
          let filtered = whs;
          if (!isOwner && effectiveTerritory && effectiveTerritory !== 'ALL') {
            filtered = whs.filter((w) => (w.territory_id || w.TerritoryID) === effectiveTerritory);
          } else if (isOwner && effectiveTerritory && effectiveTerritory !== 'ALL') {
            filtered = whs.filter((w) => (w.territory_id || w.TerritoryID) === effectiveTerritory);
          }
          const listToUse = !isOwner ? filtered : (filtered.length > 0 ? filtered : whs);
          setWarehouses(listToUse);
          setSelectedWarehouseId((prev) => {
            const stillExists = listToUse.some((w) => w.id === prev);
            return stillExists ? prev : listToUse[0]?.id || '';
          });
        }
      } catch (err) {
        if (isMounted) setError(err.message || 'Failed to fetch warehouses');
      }
    }

    loadWarehouses();
    return () => {
      isMounted = false;
    };
  }, [token, isOwner, effectiveTerritory]);

  // 2. Fetch Stocks for Selected Warehouse
  const loadWarehouseStocks = async (whId) => {
    if (!whId || !token) return;
    setLoading(true);
    setError('');
    try {
      const data = await getWarehouseStocks(whId, token);
      setStocks(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to fetch warehouse stocks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedWarehouseId) {
      loadWarehouseStocks(selectedWarehouseId);
    }
  }, [selectedWarehouseId, token]);

  const currentWarehouse = useMemo(() => {
    return warehouses.find((w) => w.id === selectedWarehouseId) || warehouses[0] || null;
  }, [warehouses, selectedWarehouseId]);

  // Extract distinct categories
  const categories = useMemo(() => {
    const set = new Set();
    stocks.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return Array.from(set).sort();
  }, [stocks]);

  // Filtered stocks
  const filteredStocks = useMemo(() => {
    return stocks.filter((s) => {
      const query = searchQuery.toLowerCase().trim();
      const matchQuery = !query || s.product_name.toLowerCase().includes(query) || s.sku.toLowerCase().includes(query);
      const matchCategory = !categoryFilter || s.category === categoryFilter;

      let matchStatus = true;
      if (stockStatusFilter === 'in_stock') {
        matchStatus = s.available_stock >= 10;
      } else if (stockStatusFilter === 'low_stock') {
        matchStatus = s.available_stock > 0 && s.available_stock < 10;
      } else if (stockStatusFilter === 'out_of_stock') {
        matchStatus = s.available_stock <= 0;
      }

      return matchQuery && matchCategory && matchStatus;
    });
  }, [stocks, searchQuery, categoryFilter, stockStatusFilter]);

  // Live Metrics
  const inStockCount = stocks.filter((s) => s.available_stock >= 10).length;
  const lowStockCount = stocks.filter((s) => s.available_stock > 0 && s.available_stock < 10).length;
  const outOfStockCount = stocks.filter((s) => s.available_stock <= 0).length;

  // Open Adjust Modal
  const handleOpenAdjustModal = (item) => {
    setAdjustingStock(item);
    setAdjustFormData({
      deltaQty: 50,
      type: 'in',
      reason: 'Supplier Inbound Restock',
    });
    setAdjustError('');
  };

  // Submit Adjust Stock
  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustingStock || !selectedWarehouseId) return;

    const delta = Number(adjustFormData.deltaQty);
    if (isNaN(delta) || delta === 0) {
      setAdjustError('Please specify a non-zero quantity change');
      return;
    }

    if (adjustFormData.type === 'adjustment' && adjustingStock.current_stock + delta < 0) {
      setAdjustError(`Adjustment cannot reduce current stock below 0 (Max reduction: -${adjustingStock.current_stock})`);
      return;
    }

    setAdjustLoading(true);
    setAdjustError('');
    try {
      const payload = {
        productId: adjustingStock.product_id,
        deltaQty: adjustFormData.type === 'in' ? Math.abs(delta) : delta,
        type: adjustFormData.type,
        reason: adjustFormData.reason.trim() || 'Manual stock update',
      };

      await adjustWarehouseStock(selectedWarehouseId, payload, token);
      showToast(`Stock for "${adjustingStock.product_name}" updated successfully!`);
      setAdjustingStock(null);
      await loadWarehouseStocks(selectedWarehouseId);
    } catch (err) {
      setAdjustError(err.message || 'Failed to adjust stock');
    } finally {
      setAdjustLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Integration Status & Warehouse Selector Card */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '8px',
              backgroundColor: '#ecfdf5',
              color: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Warehouse size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              {isOwner && warehouses.length > 1 ? (
                <select
                  value={selectedWarehouseId}
                  onChange={(e) => setSelectedWarehouseId(e.target.value)}
                  style={{
                    fontSize: '1.05rem',
                    fontWeight: '700',
                    color: '#0f172a',
                    padding: '0.35rem 0.65rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#f8fafc',
                    outline: 'none',
                    cursor: 'pointer',
                  }}
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatTerritoryName(w.territory_name || 'Territory')})
                    </option>
                  ))}
                </select>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '1.1rem', fontWeight: '700', color: '#0f172a' }}>
                    {currentWarehouse?.name || 'Assigned Logistics Warehouse'}
                  </span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: '600',
                      color: '#0284c7',
                      backgroundColor: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      padding: '0.15rem 0.5rem',
                      borderRadius: '4px',
                    }}
                  >
                    {formatTerritoryName(currentWarehouse?.territory_name || 'Bandung East')}
                  </span>
                </div>
              )}
            </div>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
              Territory Distribution Hub • Live Stock Allocation & Atomic Reservation Tracking
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#ecfdf5',
              color: '#059669',
              padding: '0.35rem 0.65rem',
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: '700',
              border: '1px solid #a7f3d0',
            }}
          >
            <ShieldCheck size={14} />
            <span>Reservation: 30 Mins TTL</span>
          </div>

          <button
            onClick={() => loadWarehouseStocks(selectedWarehouseId)}
            disabled={loading}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#eff6ff',
              color: '#0284c7',
              padding: '0.35rem 0.65rem',
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: '700',
              border: '1px solid #bfdbfe',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Warehouse Stock Metrics Ribbon */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '1rem',
        }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1rem 1.25rem',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02)',
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: '600', color: '#64748b' }}>TOTAL SKUs TRACKED</div>
          <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#0f172a', marginTop: '0.25rem' }}>
            {formatNumber(stocks.length)} Items
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1rem 1.25rem',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02)',
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: '600', color: '#059669' }}>IN-STOCK ITEMS</div>
          <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#059669', marginTop: '0.25rem' }}>
            {formatNumber(inStockCount)} Items
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1rem 1.25rem',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02)',
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: '600', color: lowStockCount > 0 ? '#d97706' : '#64748b' }}>
            LOW STOCK (&lt;10 Units)
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: '800', color: lowStockCount > 0 ? '#d97706' : '#64748b', marginTop: '0.25rem' }}>
            {formatNumber(lowStockCount)} Items
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            padding: '1rem 1.25rem',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02)',
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: '600', color: outOfStockCount > 0 ? '#dc2626' : '#64748b' }}>
            OUT OF STOCK
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: '800', color: outOfStockCount > 0 ? '#dc2626' : '#64748b', marginTop: '0.25rem' }}>
            {formatNumber(outOfStockCount)} Items
          </div>
        </div>
      </div>

      {/* Main Stock Table */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            backgroundColor: '#fafbfc',
          }}
        >
          <div>
            <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '700', color: '#0f172a' }}>
              Physical Stock & Reserved Allocation Position ({currentWarehouse?.name || 'Selected Warehouse'})
            </h4>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
              Real-time available inventory = Current Physical Stock minus Active Order Reservations
            </p>
          </div>
        </div>

        {/* Filter and Search */}
        <div
          style={{
            padding: '1rem 1.5rem',
            borderBottom: '1px solid #f1f5f9',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.75rem',
            alignItems: 'center',
            backgroundColor: '#ffffff',
          }}
        >
          <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '380px' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: '0.75rem',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#64748b',
              }}
            />
            <input
              type="text"
              placeholder="Search product name, SKU..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem 0.75rem 0.5rem 2.2rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.82rem',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{
              padding: '0.5rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.82rem',
              color: '#334155',
              backgroundColor: '#ffffff',
              outline: 'none',
            }}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={stockStatusFilter}
            onChange={(e) => setStockStatusFilter(e.target.value)}
            style={{
              padding: '0.5rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.82rem',
              color: '#334155',
              backgroundColor: '#ffffff',
              outline: 'none',
            }}
          >
            <option value="">All Stock Positions</option>
            <option value="in_stock">In Stock (&ge;10)</option>
            <option value="low_stock">Low Stock (&lt;10)</option>
            <option value="out_of_stock">Out of Stock (0)</option>
          </select>
        </div>

        {/* Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '0.85rem 1.25rem' }}>Product SKU</th>
                <th style={{ padding: '0.85rem 1.25rem' }}>Item Name</th>
                <th style={{ padding: '0.85rem 1.25rem', textAlign: 'center' }}>Physical Stock</th>
                <th style={{ padding: '0.85rem 1.25rem', textAlign: 'center' }}>Reserved Stock</th>
                <th style={{ padding: '0.85rem 1.25rem', textAlign: 'center' }}>Available Stock</th>
                <th style={{ padding: '0.85rem 1.25rem', textAlign: 'center' }}>Availability Status</th>
                <th style={{ padding: '0.85rem 1.25rem', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                    Loading warehouse stocks...
                  </td>
                </tr>
              ) : filteredStocks.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                    No items found in this warehouse matching criteria.
                  </td>
                </tr>
              ) : (
                filteredStocks.map((item) => {
                  const isOutOfStock = item.available_stock <= 0;
                  const isLowStock = item.available_stock > 0 && item.available_stock < 10;

                  return (
                    <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '1rem 1.25rem', fontFamily: 'monospace', fontWeight: '700', color: '#0284c7' }}>
                        {item.sku}
                      </td>
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <div style={{ fontWeight: '700', color: '#0f172a' }}>{item.product_name}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Category: {item.category}</div>
                      </td>
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'center', fontWeight: '700', color: '#0f172a' }}>
                        {formatNumber(item.current_stock)}
                      </td>
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'center', fontWeight: '700', color: item.reserved_stock > 0 ? '#d97706' : '#64748b' }}>
                        {formatNumber(item.reserved_stock)}
                      </td>
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'center', fontWeight: '800', color: isOutOfStock ? '#dc2626' : (isLowStock ? '#d97706' : '#059669') }}>
                        {formatNumber(item.available_stock)}
                      </td>
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'center' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            padding: '0.2rem 0.55rem',
                            borderRadius: '9999px',
                            backgroundColor: isOutOfStock ? '#fef2f2' : (isLowStock ? '#fef3c7' : '#ecfdf5'),
                            color: isOutOfStock ? '#dc2626' : (isLowStock ? '#d97706' : '#059669'),
                            fontWeight: '700',
                            fontSize: '0.75rem',
                            whiteSpace: 'nowrap',
                            border: `1px solid ${isOutOfStock ? '#fecaca' : (isLowStock ? '#fde68a' : '#a7f3d0')}`,
                          }}
                        >
                          {isOutOfStock ? <XCircle size={12} /> : (isLowStock ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />)}
                          <span>{isOutOfStock ? 'Out of Stock' : (isLowStock ? 'Low Stock' : 'In Stock')}</span>
                        </span>
                      </td>
                      <td style={{ padding: '1rem 1.25rem', textAlign: 'right' }}>
                        <button
                          onClick={() => handleOpenAdjustModal(item)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.4rem 0.75rem',
                            backgroundColor: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            fontSize: '0.78rem',
                            fontWeight: '600',
                            color: '#0f172a',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.borderColor = '#0284c7';
                            e.currentTarget.style.color = '#0284c7';
                            e.currentTarget.style.backgroundColor = '#f0f9ff';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.borderColor = '#cbd5e1';
                            e.currentTarget.style.color = '#0f172a';
                            e.currentTarget.style.backgroundColor = '#ffffff';
                          }}
                        >
                          <Plus size={13} />
                          <span>Restock / Adjust</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Adjust / Restock Stock */}
      {adjustingStock && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              maxWidth: '480px',
              width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: '#fafbfc',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Warehouse size={18} color="#0284c7" />
                <div>
                  <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: '#0f172a' }}>
                    Restock & Inventory Adjustment
                  </h4>
                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    {currentWarehouse?.name}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setAdjustingStock(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {adjustError && (
                <div
                  style={{
                    backgroundColor: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#b91c1c',
                    padding: '0.75rem',
                    borderRadius: '8px',
                    fontSize: '0.8rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <AlertCircle size={16} />
                  <span>{adjustError}</span>
                </div>
              )}

              {/* Product Info Chip */}
              <div
                style={{
                  padding: '0.75rem 1rem',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                }}
              >
                <div style={{ fontSize: '0.75rem', color: '#64748b', fontFamily: 'monospace' }}>
                  SKU: {adjustingStock.sku}
                </div>
                <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#0f172a', marginTop: '0.2rem' }}>
                  {adjustingStock.product_name}
                </div>
                <div style={{ display: 'flex', gap: '1.5rem', marginTop: '0.5rem', fontSize: '0.8rem' }}>
                  <div>
                    Physical: <strong>{adjustingStock.current_stock}</strong>
                  </div>
                  <div>
                    Reserved: <strong style={{ color: '#d97706' }}>{adjustingStock.reserved_stock}</strong>
                  </div>
                  <div>
                    Available: <strong style={{ color: '#059669' }}>{adjustingStock.available_stock}</strong>
                  </div>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                  Operation Type
                </label>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <label
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.55rem',
                      borderRadius: '6px',
                      border: `1.5px solid ${adjustFormData.type === 'in' ? '#0284c7' : '#cbd5e1'}`,
                      backgroundColor: adjustFormData.type === 'in' ? '#eff6ff' : '#ffffff',
                      cursor: 'pointer',
                      fontSize: '0.82rem',
                      fontWeight: '600',
                      color: adjustFormData.type === 'in' ? '#0284c7' : '#475569',
                    }}
                  >
                    <input
                      type="radio"
                      name="adjustType"
                      value="in"
                      checked={adjustFormData.type === 'in'}
                      onChange={() => setAdjustFormData({ ...adjustFormData, type: 'in' })}
                      style={{ display: 'none' }}
                    />
                    <span>+ Inbound Restock</span>
                  </label>

                  <label
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.55rem',
                      borderRadius: '6px',
                      border: `1.5px solid ${adjustFormData.type === 'adjustment' ? '#0284c7' : '#cbd5e1'}`,
                      backgroundColor: adjustFormData.type === 'adjustment' ? '#eff6ff' : '#ffffff',
                      cursor: 'pointer',
                      fontSize: '0.82rem',
                      fontWeight: '600',
                      color: adjustFormData.type === 'adjustment' ? '#0284c7' : '#475569',
                    }}
                  >
                    <input
                      type="radio"
                      name="adjustType"
                      value="adjustment"
                      checked={adjustFormData.type === 'adjustment'}
                      onChange={() => setAdjustFormData({ ...adjustFormData, type: 'adjustment' })}
                      style={{ display: 'none' }}
                    />
                    <span>&plusmn; Stock Count Correction</span>
                  </label>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                  {adjustFormData.type === 'in' ? 'Quantity to Add (+ Units)' : 'Delta Adjustment Units (use - for reduction)'} *
                </label>
                <input
                  type="number"
                  required
                  value={adjustFormData.deltaQty}
                  onChange={(e) => setAdjustFormData({ ...adjustFormData, deltaQty: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.9rem',
                    fontWeight: '700',
                    boxSizing: 'border-box',
                  }}
                />
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
                  Resulting Physical Stock: <strong>{formatNumber(adjustingStock.current_stock + (adjustFormData.type === 'in' ? Math.abs(Number(adjustFormData.deltaQty) || 0) : (Number(adjustFormData.deltaQty) || 0)))}</strong> units
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                  Reason / Notes / PO Reference *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Purchase Order #9921 from Supplier"
                  value={adjustFormData.reason}
                  onChange={(e) => setAdjustFormData({ ...adjustFormData, reason: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setAdjustingStock(null)}
                  style={{
                    padding: '0.55rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#334155',
                    fontSize: '0.85rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjustLoading}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.55rem 1.25rem',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    fontSize: '0.85rem',
                    fontWeight: '600',
                    cursor: adjustLoading ? 'wait' : 'pointer',
                  }}
                >
                  <Save size={15} />
                  <span>{adjustLoading ? 'Saving...' : 'Save Stock'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
