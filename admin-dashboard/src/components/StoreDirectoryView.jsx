import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Store, MapPin, CheckCircle, Clock, Plus, Edit3, Trash2, X, Search, SlidersHorizontal, AlertCircle, Save } from 'lucide-react';
import { formatCurrency, formatNumber, formatTerritoryName } from '../services/dashboardLogic.js';
import { getTerritories, getStaff, createStore, updateStore, deleteStore } from '../services/api.js';
import TerritoryManagementModal from './TerritoryManagementModal.jsx';

export default function StoreDirectoryView({
  stores = [],
  token = '',
  onRefresh = () => {},
  showToast = () => {},
  isOwner = false,
  effectiveTerritory = 'ALL',
}) {
  // Master data for dropdowns
  const [territories, setTerritories] = useState([]);
  const [salesReps, setSalesReps] = useState([]);

  // Filtering & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [territoryFilter, setTerritoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState(''); // '' | 'active' | 'archived'
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isTerritoryModalOpen, setIsTerritoryModalOpen] = useState(false);
  const [editingStore, setEditingStore] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');

  // Delete modal state
  const [deletingStore, setDeletingStore] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Form states
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    territory_id: '',
    assigned_sales_rep_id: '',
    credit_limit: 25000000,
    latitude: -6.9175,
    longitude: 107.6191,
  });

  // Reusable master data fetcher
  const loadMasterData = useCallback(async () => {
    if (!token) return;
    try {
      const [terrs, reps] = await Promise.all([
        getTerritories(token).catch(() => []),
        getStaff(token, 'sales_rep').catch(() => []),
      ]);
      const terrList = Array.isArray(terrs) ? terrs : [];
      const repList = Array.isArray(reps) ? reps : [];

      let filteredTerrs = terrList;
      let filteredReps = repList;

      if (!isOwner && effectiveTerritory && effectiveTerritory !== 'ALL') {
        filteredTerrs = terrList.filter((t) => (t.id || t.ID) === effectiveTerritory);
        filteredReps = repList.filter((r) => (r.territory_id || r.TerritoryID) === effectiveTerritory);
        setTerritoryFilter(effectiveTerritory);
      } else if (isOwner && effectiveTerritory && effectiveTerritory !== 'ALL') {
        setTerritoryFilter(effectiveTerritory);
      } else {
        setTerritoryFilter('');
      }

      setTerritories(filteredTerrs);
      setSalesReps(filteredReps);
    } catch (err) {
      console.warn('Failed to load store master data:', err);
    }
  }, [token, isOwner, effectiveTerritory]);

  // Fetch territories and sales reps when token is available
  useEffect(() => {
    loadMasterData();
  }, [loadMasterData]);

  // Normalized stores list
  const normalizedStores = useMemo(() => {
    return stores.map((st) => {
      const isVisited = st.visited_today != null
        ? Boolean(st.visited_today)
        : (st.VisitedToday != null ? Boolean(st.VisitedToday) : (st.status === 'visited'));

      const terrId = st.territory_id || st.TerritoryID || '';
      const repId = st.assigned_sales_rep_id || st.AssignedSalesRepID || null;

      const isActive = st.is_active != null
        ? Boolean(st.is_active)
        : (st.IsActive != null ? Boolean(st.IsActive) : true);

      return {
        id: st.id || st.ID,
        name: st.name || st.Name,
        address: st.address || st.Address,
        territoryId: terrId,
        territory: st.territory_name || (territories.find((t) => t.ID === terrId || t.id === terrId)?.Name) || 'Territory',
        assignedSalesRepId: repId,
        salesRep: st.sales_rep_name || (repId ? (salesReps.find((r) => r.id === repId)?.name || 'Assigned Rep') : 'Unassigned'),
        creditLimit: st.credit_limit != null ? Number(st.credit_limit) : (st.CreditLimit != null ? Number(st.CreditLimit) : 0),
        latitude: st.latitude != null ? Number(st.latitude) : -6.9175,
        longitude: st.longitude != null ? Number(st.longitude) : 107.6191,
        coords: (st.latitude != null && st.longitude != null) ? `${Number(st.latitude).toFixed(4)}, ${Number(st.longitude).toFixed(4)}` : (st.coords || '-'),
        status: isVisited ? 'visited' : 'scheduled',
        is_active: isActive,
        lastVisitedAt: st.last_visited_at || st.LastVisitedAt || null,
      };
    });
  }, [stores, territories, salesReps]);

  // Filtered stores
  const filteredStores = useMemo(() => {
    return normalizedStores.filter((st) => {
      const query = searchQuery.toLowerCase().trim();
      const matchQuery = !query || st.name.toLowerCase().includes(query) || st.address.toLowerCase().includes(query) || st.salesRep.toLowerCase().includes(query);
      const matchTerritory = !territoryFilter || st.territoryId === territoryFilter;
      const matchStatus = !statusFilter || st.status === statusFilter;
      const matchActive = !activeFilter || (activeFilter === 'active' ? st.is_active : !st.is_active);
      return matchQuery && matchTerritory && matchStatus && matchActive;
    });
  }, [normalizedStores, searchQuery, territoryFilter, statusFilter, activeFilter]);

  // Pagination slice
  const totalPages = Math.ceil(filteredStores.length / pageSize) || 1;
  const paginatedStores = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredStores.slice(start, start + pageSize);
  }, [filteredStores, currentPage, pageSize]);

  // Delete Store Handler
  const handleConfirmDelete = async () => {
    if (!deletingStore) return;
    setDeleteLoading(true);
    setDeleteError('');
    try {
      const res = await deleteStore(deletingStore.id, token);
      showToast(res.message || 'Outlet action processed successfully');
      setDeletingStore(null);
      onRefresh();
    } catch (err) {
      setDeleteError(err.message || 'Failed to delete/archive outlet');
    } finally {
      setDeleteLoading(false);
    }
  };

  // Open Create Modal
  const handleOpenCreateModal = () => {
    const defaultTerritory = (!isOwner && effectiveTerritory && effectiveTerritory !== 'ALL')
      ? effectiveTerritory
      : (territories[0]?.ID || territories[0]?.id || 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
    setFormData({
      name: '',
      address: '',
      territory_id: defaultTerritory,
      assigned_sales_rep_id: '',
      credit_limit: 25000000,
      latitude: -6.9175,
      longitude: 107.6191,
    });
    setModalError('');
    setIsCreateModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (store) => {
    setEditingStore(store);
    setFormData({
      name: store.name,
      address: store.address,
      territory_id: store.territoryId,
      assigned_sales_rep_id: store.assignedSalesRepId || '',
      credit_limit: store.creditLimit,
      latitude: store.latitude,
      longitude: store.longitude,
    });
    setModalError('');
  };

  // Submit Create Store
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setModalError('Store name is required');
      return;
    }
    if (!formData.address.trim()) {
      setModalError('Store address is required');
      return;
    }

    setModalLoading(true);
    setModalError('');

    try {
      const payload = {
        name: formData.name.trim(),
        address: formData.address.trim(),
        territory_id: formData.territory_id,
        credit_limit: Number(formData.credit_limit) || 0,
        latitude: Number(formData.latitude) || -6.9175,
        longitude: Number(formData.longitude) || 107.6191,
      };
      if (formData.assigned_sales_rep_id && formData.assigned_sales_rep_id !== 'unassigned') {
        payload.assigned_sales_rep_id = formData.assigned_sales_rep_id;
      }

      await createStore(payload, token);
      showToast(`Outlet "${payload.name}" registered successfully!`);
      setIsCreateModalOpen(false);
      await onRefresh();
    } catch (err) {
      setModalError(err.message || 'Failed to register store');
    } finally {
      setModalLoading(false);
    }
  };

  // Submit Edit Store
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingStore) return;
    if (!formData.name.trim()) {
      setModalError('Store name is required');
      return;
    }
    if (!formData.address.trim()) {
      setModalError('Store address is required');
      return;
    }

    setModalLoading(true);
    setModalError('');

    try {
      const payload = {
        name: formData.name.trim(),
        address: formData.address.trim(),
        territory_id: formData.territory_id,
        credit_limit: Number(formData.credit_limit) || 0,
        latitude: Number(formData.latitude) || -6.9175,
        longitude: Number(formData.longitude) || 107.6191,
        assigned_sales_rep_id: formData.assigned_sales_rep_id === 'unassigned' || !formData.assigned_sales_rep_id
          ? 'unassigned'
          : formData.assigned_sales_rep_id,
      };

      await updateStore(editingStore.id, payload, token);
      showToast(`Outlet "${payload.name}" updated successfully! Credit Limit: ${formatCurrency(payload.credit_limit)}`);
      setEditingStore(null);
      await onRefresh();
    } catch (err) {
      setModalError(err.message || 'Failed to update store');
    } finally {
      setModalLoading(false);
    }
  };

  // Filter sales reps by territory in modal dropdown
  const filteredRepsForModal = useMemo(() => {
    if (!formData.territory_id) return salesReps;
    return salesReps.filter((r) => r.territory_id === formData.territory_id);
  }, [salesReps, formData.territory_id]);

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
      {/* Header bar */}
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: '#0f172a' }}>
              Outlet Directory & Store Master Data
            </h3>
            <span
              style={{
                backgroundColor: '#eff6ff',
                color: '#0284c7',
                fontSize: '0.72rem',
                fontWeight: '700',
                padding: '0.15rem 0.55rem',
                borderRadius: '9999px',
              }}
            >
              {formatNumber(filteredStores.length)} Outlets
            </span>
          </div>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
            Manage store credit limits, territory assignments, sales rep routes, and field check-in status
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {isOwner && (
            <button
              type="button"
              onClick={() => setIsTerritoryModalOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 0.95rem',
                backgroundColor: '#f8fafc',
                color: '#0f172a',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontWeight: '600',
                fontSize: '0.85rem',
                cursor: 'pointer',
                boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
                transition: 'all 0.15s ease',
              }}
            >
              <MapPin size={16} color="#0284c7" />
              <span>Manage Territories</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenCreateModal}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 1rem',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              fontWeight: '600',
              fontSize: '0.85rem',
              cursor: 'pointer',
              boxShadow: '0 1px 2px rgba(2, 132, 199, 0.2)',
            }}
          >
            <Plus size={16} />
            <span>Register New Store</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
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
            placeholder="Search outlet name, address, rep..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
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

        {isOwner ? (
          <select
            value={territoryFilter}
            onChange={(e) => {
              setTerritoryFilter(e.target.value);
              setCurrentPage(1);
            }}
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
            <option value="">All Territories</option>
            {territories.map((t) => (
              <option key={t.ID || t.id} value={t.ID || t.id}>
                {formatTerritoryName(t.Name || t.name)}
              </option>
            ))}
          </select>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.45rem 0.75rem',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              border: '1px solid #cbd5e1',
              fontSize: '0.82rem',
              fontWeight: '600',
              color: '#0f172a',
            }}
          >
            <MapPin size={13} color="#0284c7" />
            <span>{formatTerritoryName(territories[0]?.Name || territories[0]?.name || 'Bandung East')}</span>
          </div>
        )}

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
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
          <option value="">All Visit Statuses</option>
          <option value="visited">Visited Today</option>
          <option value="scheduled">Scheduled</option>
        </select>

        <select
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value);
            setCurrentPage(1);
          }}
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
          <option value="">All Outlets (Active & Archived)</option>
          <option value="active">Active Only</option>
          <option value="archived">Archived Only</option>
        </select>
      </div>

      {/* Table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase' }}>
              <th style={{ padding: '0.85rem 1.25rem', whiteSpace: 'nowrap' }}>Store / Outlet Name</th>
              <th style={{ padding: '0.85rem 1.25rem', whiteSpace: 'nowrap' }}>Territory</th>
              <th style={{ padding: '0.85rem 1.25rem', whiteSpace: 'nowrap' }}>Assigned Sales Rep</th>
              <th style={{ padding: '0.85rem 1.25rem', whiteSpace: 'nowrap' }}>Credit Limit</th>
              <th style={{ padding: '0.85rem 1.25rem', whiteSpace: 'nowrap' }}>GPS Coordinates</th>
              <th style={{ padding: '0.85rem 1.25rem', whiteSpace: 'nowrap' }}>Visit Status</th>
              <th style={{ padding: '0.85rem 1.25rem', textAlign: 'right', whiteSpace: 'nowrap' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {paginatedStores.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                  No outlets found matching your search and filter criteria.
                </td>
              </tr>
            ) : (
              paginatedStores.map((st) => (
                <tr key={st.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '1rem 1.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <div
                        style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '8px',
                          backgroundColor: st.is_active ? '#eff6ff' : '#f1f5f9',
                          color: st.is_active ? '#0284c7' : '#64748b',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Store size={18} />
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span style={{ fontWeight: '700', color: st.is_active ? '#0f172a' : '#64748b' }}>
                            {st.name}
                          </span>
                          {!st.is_active && (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                backgroundColor: '#f1f5f9',
                                color: '#64748b',
                                padding: '0.1rem 0.45rem',
                                borderRadius: '4px',
                                border: '1px solid #cbd5e1',
                                fontWeight: '700',
                              }}
                            >
                              Archived
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{st.address}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '1rem 1.25rem', color: '#334155', fontWeight: '500' }}>
                    {st.territory}
                  </td>
                  <td style={{ padding: '1rem 1.25rem', color: '#0f172a', fontWeight: '600' }}>
                    {st.salesRep}
                  </td>
                  <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: '700', color: st.creditLimit === 0 ? '#dc2626' : '#059669', whiteSpace: 'nowrap' }}>
                      {formatCurrency(st.creditLimit)}
                    </div>
                    {st.creditLimit === 0 && (
                      <span style={{ fontSize: '0.7rem', color: '#dc2626', fontWeight: '600', whiteSpace: 'nowrap' }}>
                        (Credit Frozen)
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '1rem 1.25rem', fontFamily: 'monospace', fontSize: '0.78rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                    {st.coords}
                  </td>
                  <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        fontSize: '0.75rem',
                        fontWeight: '700',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '9999px',
                        whiteSpace: 'nowrap',
                        backgroundColor: st.status === 'visited' ? '#ecfdf5' : '#fef3c7',
                        color: st.status === 'visited' ? '#059669' : '#d97706',
                        border: `1px solid ${st.status === 'visited' ? '#a7f3d0' : '#fde68a'}`,
                      }}
                    >
                      {st.status === 'visited' ? <CheckCircle size={12} style={{ flexShrink: 0 }} /> : <Clock size={12} style={{ flexShrink: 0 }} />}
                      <span>{st.status === 'visited' ? 'Visited' : 'Scheduled'}</span>
                    </span>
                    {st.lastVisitedAt && (
                      <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.25rem', whiteSpace: 'nowrap' }}>
                        At {new Date(st.lastVisitedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '1rem 1.25rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.45rem', whiteSpace: 'nowrap' }}>
                      <button
                        onClick={() => handleOpenEditModal(st)}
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
                          whiteSpace: 'nowrap',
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
                        <Edit3 size={13} />
                        <span>Edit & Credit</span>
                      </button>

                      <button
                        onClick={() => {
                          setDeletingStore(st);
                          setDeleteError('');
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.4rem 0.65rem',
                          backgroundColor: '#ffffff',
                          border: '1px solid #fecaca',
                          borderRadius: '6px',
                          fontSize: '0.78rem',
                          fontWeight: '600',
                          color: '#dc2626',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          transition: 'all 0.15s ease',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#fef2f2';
                          e.currentTarget.style.borderColor = '#dc2626';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = '#ffffff';
                          e.currentTarget.style.borderColor = '#fecaca';
                        }}
                        title="Delete or Archive Outlet"
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <div
          style={{
            padding: '0.85rem 1.5rem',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#fafbfc',
            fontSize: '0.8rem',
            color: '#64748b',
          }}
        >
          <div>
            Showing {formatNumber((currentPage - 1) * pageSize + 1)} to {formatNumber(Math.min(currentPage * pageSize, filteredStores.length))} of {formatNumber(filteredStores.length)} stores
          </div>
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage === 1}
              style={{
                padding: '0.35rem 0.75rem',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                backgroundColor: '#ffffff',
                cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                opacity: currentPage === 1 ? 0.5 : 1,
              }}
            >
              Previous
            </button>
            <span style={{ padding: '0.35rem 0.6rem', fontWeight: '600', color: '#0f172a' }}>
              Page {formatNumber(currentPage)} of {formatNumber(totalPages)}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={currentPage === totalPages}
              style={{
                padding: '0.35rem 0.75rem',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                backgroundColor: '#ffffff',
                cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                opacity: currentPage === totalPages ? 0.5 : 1,
              }}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Modal: Register New Store */}
      {isCreateModalOpen && (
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
              maxWidth: '520px',
              width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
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
                <Store size={18} color="#0284c7" />
                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: '#0f172a' }}>
                  Register New Store / Outlet
                </h4>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {modalError && (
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
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                  Store / Outlet Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Berkah Mandiri Grocery"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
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

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                  Store Address *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Jl. Buah Batu No. 120, Bandung"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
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

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                    Territory *
                  </label>
                  <select
                    value={formData.territory_id}
                    disabled={!isOwner}
                    onChange={(e) => setFormData({ ...formData, territory_id: e.target.value, assigned_sales_rep_id: '' })}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      backgroundColor: !isOwner ? '#f1f5f9' : '#ffffff',
                      boxSizing: 'border-box',
                      cursor: !isOwner ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {territories.map((t) => (
                      <option key={t.ID || t.id} value={t.ID || t.id}>
                        {formatTerritoryName(t.Name || t.name)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                    Assigned Sales Rep
                  </label>
                  <select
                    value={formData.assigned_sales_rep_id}
                    onChange={(e) => setFormData({ ...formData, assigned_sales_rep_id: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      backgroundColor: '#ffffff',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="">Unassigned</option>
                    {filteredRepsForModal.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                  Credit Limit (IDR)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={formData.credit_limit ? formatNumber(formData.credit_limit) : ''}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9]/g, '');
                    setFormData({ ...formData, credit_limit: clean ? parseInt(clean, 10) : 0 });
                  }}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    fontWeight: '600',
                    boxSizing: 'border-box',
                  }}
                />
                <div style={{ fontSize: '0.72rem', color: '#059669', marginTop: '0.25rem', fontWeight: '600' }}>
                  Formatted: {formatCurrency(formData.credit_limit)}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={formData.latitude}
                    onChange={(e) => setFormData({ ...formData, latitude: Number(e.target.value) })}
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
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={formData.longitude}
                    onChange={(e) => setFormData({ ...formData, longitude: Number(e.target.value) })}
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
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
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
                  disabled={modalLoading}
                  style={{
                    padding: '0.55rem 1.25rem',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    fontSize: '0.85rem',
                    fontWeight: '600',
                    cursor: modalLoading ? 'wait' : 'pointer',
                  }}
                >
                  {modalLoading ? 'Saving...' : 'Register Store'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Store & Credit Limit */}
      {editingStore && (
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
              maxWidth: '520px',
              width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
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
                <Edit3 size={18} color="#0284c7" />
                <div>
                  <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: '#0f172a' }}>
                    Edit Store & Credit Limit
                  </h4>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', fontFamily: 'monospace' }}>
                    ID: {editingStore.id}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setEditingStore(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {modalError && (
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
                  <span>{modalError}</span>
                </div>
              )}

              {/* Credit Limit Callout */}
              <div
                style={{
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: '8px',
                  padding: '0.75rem 1rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', color: '#166534' }}>
                    Credit Limit Assignment (IDR)
                  </label>
                  <span style={{ fontSize: '0.72rem', color: '#166534', fontWeight: '600' }}>
                    Active: {formatCurrency(formData.credit_limit)}
                  </span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={formData.credit_limit ? formatNumber(formData.credit_limit) : ''}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9]/g, '');
                    setFormData({ ...formData, credit_limit: clean ? parseInt(clean, 10) : 0 });
                  }}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #86efac',
                    fontSize: '0.9rem',
                    fontWeight: '700',
                    color: '#0f172a',
                    boxSizing: 'border-box',
                    backgroundColor: '#ffffff',
                  }}
                />
                <p style={{ margin: '0.35rem 0 0', fontSize: '0.72rem', color: '#15803d' }}>
                  Setting to Rp 0 forces COD/High-Risk restriction; setting positive limit enables normal credit terms.
                </p>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                  Store / Outlet Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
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

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                  Store Address *
                </label>
                <input
                  type="text"
                  required
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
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

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                    Territory
                  </label>
                  <select
                    value={formData.territory_id}
                    disabled={!isOwner}
                    onChange={(e) => setFormData({ ...formData, territory_id: e.target.value, assigned_sales_rep_id: 'unassigned' })}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      backgroundColor: !isOwner ? '#f1f5f9' : '#ffffff',
                      boxSizing: 'border-box',
                      cursor: !isOwner ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {territories.map((t) => (
                      <option key={t.ID || t.id} value={t.ID || t.id}>
                        {t.Name || t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                    Assigned Sales Rep
                  </label>
                  <select
                    value={formData.assigned_sales_rep_id || 'unassigned'}
                    onChange={(e) => setFormData({ ...formData, assigned_sales_rep_id: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      backgroundColor: '#ffffff',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="unassigned">Unassigned</option>
                    {filteredRepsForModal.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={formData.latitude}
                    onChange={(e) => setFormData({ ...formData, latitude: Number(e.target.value) })}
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
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '600', color: '#334155', marginBottom: '0.35rem' }}>
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={formData.longitude}
                    onChange={(e) => setFormData({ ...formData, longitude: Number(e.target.value) })}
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
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setEditingStore(null)}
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
                  disabled={modalLoading}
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
                    cursor: modalLoading ? 'wait' : 'pointer',
                  }}
                >
                  <Save size={15} />
                  <span>{modalLoading ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingStore && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
          onClick={() => !deleteLoading && setDeletingStore(null)}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              width: '100%',
              maxWidth: '460px',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid #fee2e2',
                backgroundColor: '#fef2f2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#991b1b', fontWeight: '700' }}>
                <Trash2 size={18} />
                <span>Delete / Archive Outlet</span>
              </div>
              <button
                onClick={() => !deleteLoading && setDeletingStore(null)}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '0.2rem' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.5rem' }}>
              {deleteError && (
                <div
                  style={{
                    padding: '0.75rem',
                    backgroundColor: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: '6px',
                    color: '#dc2626',
                    fontSize: '0.8rem',
                    marginBottom: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <AlertCircle size={15} />
                  <span>{deleteError}</span>
                </div>
              )}

              <p style={{ margin: '0 0 0.85rem', fontSize: '0.9rem', color: '#1e293b' }}>
                Are you sure you want to delete outlet <strong>{deletingStore.name}</strong> ({deletingStore.territory})?
              </p>

              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '0.85rem',
                  fontSize: '0.78rem',
                  color: '#475569',
                  lineHeight: 1.5,
                }}
              >
                <div style={{ fontWeight: '700', color: '#0f172a', marginBottom: '0.25rem' }}>
                  ℹ️ Data Protection Policy:
                </div>
                • If this outlet has never had visits or orders, it will be <strong>permanently deleted</strong>.<br />
                • If it has historical visits or orders, it will be safely <strong>archived/deactivated</strong> so past transactions and route logs remain intact.
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button
                  type="button"
                  disabled={deleteLoading}
                  onClick={() => setDeletingStore(null)}
                  style={{
                    padding: '0.6rem 1rem',
                    backgroundColor: '#f1f5f9',
                    color: '#475569',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    fontSize: '0.82rem',
                    fontWeight: '600',
                    cursor: deleteLoading ? 'not-allowed' : 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteLoading}
                  onClick={handleConfirmDelete}
                  style={{
                    padding: '0.6rem 1.25rem',
                    backgroundColor: '#dc2626',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '0.82rem',
                    fontWeight: '700',
                    cursor: deleteLoading ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    boxShadow: '0 2px 4px rgba(220, 38, 38, 0.25)',
                  }}
                >
                  {deleteLoading ? 'Processing...' : 'Confirm Delete / Archive'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Territory Management Modal */}
      <TerritoryManagementModal
        isOpen={isTerritoryModalOpen}
        onClose={() => setIsTerritoryModalOpen(false)}
        token={token}
        showToast={showToast}
        onTerritoriesUpdated={async () => {
          await loadMasterData();
          await onRefresh();
        }}
      />
    </div>
  );
}
