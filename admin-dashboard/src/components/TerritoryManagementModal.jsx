import React, { useState, useEffect, useMemo } from 'react';
import {
  MapPin,
  Plus,
  Edit3,
  Trash2,
  X,
  Search,
  AlertCircle,
  CheckCircle2,
  Store,
  Users,
  Warehouse,
  Loader2,
  Save,
  HelpCircle,
} from 'lucide-react';
import {
  getTerritoriesWithStats,
  createTerritory,
  updateTerritory,
  deleteTerritory,
} from '../services/api.js';

export default function TerritoryManagementModal({
  isOpen,
  onClose,
  token,
  showToast = () => {},
  onTerritoriesUpdated = () => {},
}) {
  const [territories, setTerritories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Create form state
  const [newTerritoryName, setNewTerritoryName] = useState('');
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState('');

  // Edit / Rename modal state
  const [editingTerritory, setEditingTerritory] = useState(null);
  const [editName, setEditName] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState('');

  // Delete confirmation state
  const [deletingTerritory, setDeletingTerritory] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Load territories with stats
  const fetchTerritories = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const data = await getTerritoriesWithStats(token);
      setTerritories(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to fetch territories');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchTerritories();
      setNewTerritoryName('');
      setCreateError('');
      setEditingTerritory(null);
      setDeletingTerritory(null);
    }
  }, [isOpen, token]);

  // Filtered list
  const filteredTerritories = useMemo(() => {
    if (!searchQuery.trim()) return territories;
    const q = searchQuery.toLowerCase();
    return territories.filter((t) => t.name.toLowerCase().includes(q));
  }, [territories, searchQuery]);

  // Handle Create
  const handleCreate = async (e) => {
    e.preventDefault();
    const trimmed = newTerritoryName.trim();
    if (!trimmed) {
      setCreateError('Territory name cannot be empty');
      return;
    }

    setCreateLoading(true);
    setCreateError('');
    try {
      await createTerritory({ name: trimmed }, token);
      showToast(`Territory "${trimmed}" created successfully!`);
      setNewTerritoryName('');
      await fetchTerritories();
      onTerritoriesUpdated();
    } catch (err) {
      setCreateError(err.message || 'Failed to create territory');
    } finally {
      setCreateLoading(false);
    }
  };

  // Open Edit Modal
  const openEditModal = (terr) => {
    setEditingTerritory(terr);
    setEditName(terr.name);
    setEditError('');
  };

  // Handle Update / Rename
  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingTerritory) return;
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditError('Territory name cannot be empty');
      return;
    }

    setEditLoading(true);
    setEditError('');
    try {
      await updateTerritory(editingTerritory.id, { name: trimmed }, token);
      showToast(`Territory renamed to "${trimmed}" successfully!`);
      setEditingTerritory(null);
      await fetchTerritories();
      onTerritoriesUpdated();
    } catch (err) {
      setEditError(err.message || 'Failed to update territory');
    } finally {
      setEditLoading(false);
    }
  };

  // Handle Delete
  const handleDeleteConfirm = async () => {
    if (!deletingTerritory) return;
    setDeleteLoading(true);
    setDeleteError('');
    try {
      await deleteTerritory(deletingTerritory.id, token);
      showToast(`Territory "${deletingTerritory.name}" deleted successfully!`);
      setDeletingTerritory(null);
      await fetchTerritories();
      onTerritoriesUpdated();
    } catch (err) {
      setDeleteError(err.message || 'Failed to delete territory');
    } finally {
      setDeleteLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(3px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '1000px',
          height: '88vh',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          animation: 'fadeIn 0.15s ease-out',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '1.25rem 1.75rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: '#eff6ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0284c7',
              }}
            >
              <MapPin size={22} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '700', color: '#0f172a' }}>
                Territory & Regional Area Management
              </h2>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                Manage operational coverage zones, distribution territories, and view outlet/staff distribution
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: '0.4rem',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '1.25rem 1.75rem', overflowY: 'auto', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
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

          {/* Quick Add Territory Section */}
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '1rem 1.25rem',
              marginBottom: '1.5rem',
            }}
          >
            <div style={{ fontSize: '0.82rem', fontWeight: '700', color: '#334155', marginBottom: '0.5rem' }}>
              Add New Regional Territory
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '240px' }}>
                <input
                  type="text"
                  placeholder="e.g. Wilayah Cirebon & Indramayu"
                  value={newTerritoryName}
                  onChange={(e) => setNewTerritoryName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.85rem',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    fontSize: '0.88rem',
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={createLoading || !newTerritoryName.trim()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.6rem 1.25rem',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '600',
                  fontSize: '0.85rem',
                  cursor: createLoading || !newTerritoryName.trim() ? 'not-allowed' : 'pointer',
                  opacity: createLoading || !newTerritoryName.trim() ? 0.7 : 1,
                  boxShadow: '0 1px 2px rgba(2, 132, 199, 0.2)',
                  whiteSpace: 'nowrap',
                }}
              >
                {createLoading ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                Add Territory
              </button>
            </form>
            {createError && (
              <div style={{ color: '#dc2626', fontSize: '0.78rem', marginTop: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <AlertCircle size={14} />
                {createError}
              </div>
            )}
          </div>

          {/* Search bar & Territory Count */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '1rem',
              gap: '1rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ position: 'relative', width: '280px' }}>
              <Search
                size={16}
                style={{
                  position: 'absolute',
                  left: '0.75rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#94a3b8',
                }}
              />
              <input
                type="text"
                placeholder="Search territories..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem 0.5rem 2.2rem',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  fontSize: '0.85rem',
                  boxSizing: 'border-box',
                  outline: 'none',
                }}
              />
            </div>
            <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
              Showing <strong>{filteredTerritories.length}</strong> of <strong>{territories.length}</strong> territories
            </div>
          </div>

          {/* Territory Table Scrollable Container */}
          <div
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              overflowY: 'auto',
              overflowX: 'auto',
              flex: 1,
              minHeight: '260px',
              backgroundColor: '#ffffff',
              boxShadow: 'inset 0 1px 2px rgba(0, 0, 0, 0.02)',
            }}
          >
            <table
              style={{
                width: '100%',
                minWidth: '820px',
                borderCollapse: 'separate',
                borderSpacing: 0,
                textAlign: 'left',
                fontSize: '0.85rem',
              }}
            >
              <thead
                style={{
                  position: 'sticky',
                  top: 0,
                  zIndex: 20,
                  backgroundColor: '#f8fafc',
                }}
              >
                <tr style={{ backgroundColor: '#f8fafc' }}>
                  <th
                    style={{
                      position: 'sticky',
                      top: 0,
                      zIndex: 20,
                      padding: '0.8rem 1rem',
                      color: '#475569',
                      fontWeight: '700',
                      whiteSpace: 'nowrap',
                      backgroundColor: '#f8fafc',
                      borderBottom: '2px solid #e2e8f0',
                    }}
                  >
                    Territory Name
                  </th>
                  <th
                    style={{
                      position: 'sticky',
                      top: 0,
                      zIndex: 20,
                      padding: '0.8rem 1rem',
                      color: '#475569',
                      fontWeight: '700',
                      whiteSpace: 'nowrap',
                      textAlign: 'center',
                      backgroundColor: '#f8fafc',
                      borderBottom: '2px solid #e2e8f0',
                    }}
                  >
                    Assigned Outlets
                  </th>
                  <th
                    style={{
                      position: 'sticky',
                      top: 0,
                      zIndex: 20,
                      padding: '0.8rem 1rem',
                      color: '#475569',
                      fontWeight: '700',
                      whiteSpace: 'nowrap',
                      textAlign: 'center',
                      backgroundColor: '#f8fafc',
                      borderBottom: '2px solid #e2e8f0',
                    }}
                  >
                    Sales Reps
                  </th>
                  <th
                    style={{
                      position: 'sticky',
                      top: 0,
                      zIndex: 20,
                      padding: '0.8rem 1rem',
                      color: '#475569',
                      fontWeight: '700',
                      whiteSpace: 'nowrap',
                      textAlign: 'center',
                      backgroundColor: '#f8fafc',
                      borderBottom: '2px solid #e2e8f0',
                    }}
                  >
                    Warehouses
                  </th>
                  <th
                    style={{
                      position: 'sticky',
                      top: 0,
                      zIndex: 20,
                      padding: '0.8rem 1rem',
                      color: '#475569',
                      fontWeight: '700',
                      whiteSpace: 'nowrap',
                      backgroundColor: '#f8fafc',
                      borderBottom: '2px solid #e2e8f0',
                    }}
                  >
                    Created Date
                  </th>
                  <th
                    style={{
                      position: 'sticky',
                      top: 0,
                      zIndex: 20,
                      padding: '0.8rem 1.25rem 0.8rem 1rem',
                      color: '#475569',
                      fontWeight: '700',
                      whiteSpace: 'nowrap',
                      textAlign: 'right',
                      backgroundColor: '#f8fafc',
                      borderBottom: '2px solid #e2e8f0',
                    }}
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                      <Loader2 size={24} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 0.5rem' }} />
                      <div>Loading territories...</div>
                    </td>
                  </tr>
                ) : filteredTerritories.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '2.5rem', textAlign: 'center', color: '#94a3b8' }}>
                      No territories found matching "{searchQuery}"
                    </td>
                  </tr>
                ) : (
                  filteredTerritories.map((terr) => {
                    const storeCount = terr.total_stores || 0;
                    const repCount = terr.total_sales_reps || 0;
                    const whCount = terr.total_warehouses || 0;
                    const isInUse = storeCount > 0 || repCount > 0 || whCount > 0;

                    let createdStr = '-';
                    if (terr.created_at) {
                      const d = new Date(terr.created_at);
                      createdStr = d.toLocaleDateString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      });
                    }

                    return (
                      <tr
                        key={terr.id}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          transition: 'background-color 0.15s ease',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8fafc')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                      >
                        {/* Name */}
                        <td style={{ padding: '0.85rem 1rem', fontWeight: '600', color: '#0f172a', whiteSpace: 'nowrap', borderBottom: '1px solid #f1f5f9' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <MapPin size={16} color="#0284c7" />
                            <span>{terr.name}</span>
                          </div>
                        </td>

                        {/* Outlets */}
                        <td style={{ padding: '0.85rem 1rem', textAlign: 'center', whiteSpace: 'nowrap', borderBottom: '1px solid #f1f5f9' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              padding: '0.2rem 0.6rem',
                              borderRadius: '9999px',
                              fontSize: '0.75rem',
                              fontWeight: '700',
                              backgroundColor: storeCount > 0 ? '#eff6ff' : '#f1f5f9',
                              color: storeCount > 0 ? '#0284c7' : '#94a3b8',
                            }}
                          >
                            <Store size={13} />
                            {storeCount}
                          </span>
                        </td>

                        {/* Sales Reps */}
                        <td style={{ padding: '0.85rem 1rem', textAlign: 'center', whiteSpace: 'nowrap', borderBottom: '1px solid #f1f5f9' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              padding: '0.2rem 0.6rem',
                              borderRadius: '9999px',
                              fontSize: '0.75rem',
                              fontWeight: '700',
                              backgroundColor: repCount > 0 ? '#ecfdf5' : '#f1f5f9',
                              color: repCount > 0 ? '#059669' : '#94a3b8',
                            }}
                          >
                            <Users size={13} />
                            {repCount}
                          </span>
                        </td>

                        {/* Warehouses */}
                        <td style={{ padding: '0.85rem 1rem', textAlign: 'center', whiteSpace: 'nowrap', borderBottom: '1px solid #f1f5f9' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              padding: '0.2rem 0.6rem',
                              borderRadius: '9999px',
                              fontSize: '0.75rem',
                              fontWeight: '700',
                              backgroundColor: whCount > 0 ? '#f5f3ff' : '#f1f5f9',
                              color: whCount > 0 ? '#7c3aed' : '#94a3b8',
                            }}
                          >
                            <Warehouse size={13} />
                            {whCount}
                          </span>
                        </td>

                        {/* Created At */}
                        <td style={{ padding: '0.85rem 1rem', color: '#64748b', fontSize: '0.8rem', whiteSpace: 'nowrap', borderBottom: '1px solid #f1f5f9' }}>
                          {createdStr}
                        </td>

                        {/* Actions */}
                        <td style={{ padding: '0.85rem 1.25rem 0.85rem 1rem', textAlign: 'right', whiteSpace: 'nowrap', borderBottom: '1px solid #f1f5f9' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.45rem', whiteSpace: 'nowrap' }}>
                            <button
                              onClick={() => openEditModal(terr)}
                              title="Rename Territory"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                padding: '0.35rem 0.65rem',
                                backgroundColor: '#f1f5f9',
                                color: '#334155',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                fontSize: '0.78rem',
                                fontWeight: '600',
                                cursor: 'pointer',
                              }}
                            >
                              <Edit3 size={14} />
                              Rename
                            </button>

                            <button
                              onClick={() => {
                                setDeletingTerritory(terr);
                                setDeleteError('');
                              }}
                              title={
                                isInUse
                                  ? `Protected: Assigned to ${storeCount} stores, ${repCount} reps, ${whCount} warehouses`
                                  : 'Delete Territory'
                              }
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                padding: '0.35rem 0.65rem',
                                backgroundColor: isInUse ? '#f8fafc' : '#fef2f2',
                                color: isInUse ? '#94a3b8' : '#dc2626',
                                border: `1px solid ${isInUse ? '#e2e8f0' : '#fecaca'}`,
                                borderRadius: '6px',
                                fontSize: '0.78rem',
                                fontWeight: '600',
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={14} />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '1rem 1.75rem',
            borderTop: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: '0.55rem 1.25rem',
              backgroundColor: '#ffffff',
              color: '#334155',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              fontWeight: '600',
              fontSize: '0.85rem',
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>
      </div>

      {/* Sub-Modal: Rename Territory */}
      {editingTerritory && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              width: '100%',
              maxWidth: '440px',
              padding: '1.5rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Edit3 size={18} color="#0284c7" />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: '#0f172a' }}>
                  Rename Territory
                </h3>
              </div>
              <button
                onClick={() => setEditingTerritory(null)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            {editError && (
              <div
                style={{
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#dc2626',
                  borderRadius: '6px',
                  padding: '0.6rem 0.8rem',
                  fontSize: '0.82rem',
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <AlertCircle size={14} />
                {editError}
              </div>
            )}

            <form onSubmit={handleUpdate}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '600', color: '#475569', marginBottom: '0.4rem' }}>
                Territory Name
              </label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.65rem 0.85rem',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  boxSizing: 'border-box',
                  outline: 'none',
                  marginBottom: '1.25rem',
                }}
                autoFocus
              />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setEditingTerritory(null)}
                  style={{
                    padding: '0.55rem 1rem',
                    backgroundColor: '#f8fafc',
                    color: '#475569',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLoading || !editName.trim()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.55rem 1.2rem',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    fontWeight: '600',
                    cursor: editLoading || !editName.trim() ? 'not-allowed' : 'pointer',
                  }}
                >
                  {editLoading ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sub-Modal: Delete Confirmation & Protection Alert */}
      {deletingTerritory && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              width: '100%',
              maxWidth: '480px',
              padding: '1.75rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            }}
          >
            {/* If territory has dependencies: explain constraint protection */}
            {((deletingTerritory.total_stores || 0) > 0 ||
              (deletingTerritory.total_sales_reps || 0) > 0 ||
              (deletingTerritory.total_warehouses || 0) > 0) ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#b45309', marginBottom: '0.75rem' }}>
                  <AlertCircle size={22} />
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700' }}>
                    Territory Cannot Be Deleted
                  </h3>
                </div>
                <p style={{ margin: '0 0 1rem', fontSize: '0.88rem', color: '#475569', lineHeight: 1.5 }}>
                  The territory <strong>"{deletingTerritory.name}"</strong> is currently in active operational use:
                </p>
                <div
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: '8px',
                    padding: '0.85rem 1rem',
                    marginBottom: '1.25rem',
                    fontSize: '0.84rem',
                    color: '#92400e',
                  }}
                >
                  <ul style={{ margin: 0, paddingLeft: '1.25rem', lineHeight: 1.6 }}>
                    <li>
                      <strong>{deletingTerritory.total_stores || 0}</strong> assigned retail outlet(s)
                    </li>
                    <li>
                      <strong>{deletingTerritory.total_sales_reps || 0}</strong> assigned sales representative(s)
                    </li>
                    <li>
                      <strong>{deletingTerritory.total_warehouses || 0}</strong> registered regional warehouse(s)
                    </li>
                  </ul>
                  <div style={{ marginTop: '0.6rem', fontSize: '0.78rem' }}>
                    To safely remove this territory, please reassign or remove these outlets, reps, and warehouses first.
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => setDeletingTerritory(null)}
                    style={{
                      padding: '0.55rem 1.25rem',
                      backgroundColor: '#f1f5f9',
                      color: '#334155',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      fontSize: '0.85rem',
                      fontWeight: '600',
                      cursor: 'pointer',
                    }}
                  >
                    I Understand
                  </button>
                </div>
              </div>
            ) : (
              /* If territory has 0 dependencies: allow deletion */
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#dc2626', marginBottom: '0.75rem' }}>
                  <Trash2 size={22} />
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700' }}>
                    Delete Territory Confirmation
                  </h3>
                </div>
                <p style={{ margin: '0 0 1rem', fontSize: '0.88rem', color: '#475569', lineHeight: 1.5 }}>
                  Are you sure you want to permanently delete the territory <strong>"{deletingTerritory.name}"</strong>?
                  This territory has 0 assigned outlets or staff. This action cannot be undone.
                </p>

                {deleteError && (
                  <div
                    style={{
                      backgroundColor: '#fef2f2',
                      border: '1px solid #fecaca',
                      color: '#dc2626',
                      borderRadius: '6px',
                      padding: '0.6rem 0.8rem',
                      fontSize: '0.82rem',
                      marginBottom: '1rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                    }}
                  >
                    <AlertCircle size={14} />
                    {deleteError}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                  <button
                    onClick={() => setDeletingTerritory(null)}
                    disabled={deleteLoading}
                    style={{
                      padding: '0.55rem 1rem',
                      backgroundColor: '#f8fafc',
                      color: '#475569',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      fontSize: '0.85rem',
                      fontWeight: '600',
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteConfirm}
                    disabled={deleteLoading}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.55rem 1.2rem',
                      backgroundColor: '#dc2626',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '0.85rem',
                      fontWeight: '600',
                      cursor: deleteLoading ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {deleteLoading ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                    Confirm Delete
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
