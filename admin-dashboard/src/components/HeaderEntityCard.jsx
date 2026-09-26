import React from 'react';
import {
  ChevronLeft,
  MapPin,
  Phone,
  Mail,
  Bookmark,
  Share2,
  ExternalLink,
  ChevronDown,
  Check,
} from 'lucide-react';
import { formatCurrency } from '../services/dashboardLogic.js';

export default function HeaderEntityCard({
  selectedTerritory,
  territoryReport,
  staff,
  period,
}) {
  const territoryName = territoryReport?.territory_name || selectedTerritory || 'Wilayah Bandung Timur';
  const totalRevenue = territoryReport?.total_revenue != null ? territoryReport.total_revenue : 1672000;
  const storeCoverage = territoryReport?.store_coverage?.coverage_percentage != null
    ? territoryReport.store_coverage.coverage_percentage
    : 100;

  // Pipeline stages for distribution order flow
  const stages = [
    { id: 'draft', label: 'Draft Order (ULID)', status: 'done' },
    { id: 'synced', label: 'Tersinkron Server', status: 'done' },
    { id: 'reserved', label: 'Reservasi Stok', status: 'done' },
    { id: 'approved', label: 'Perlu Approval', status: 'active' },
    { id: 'picking', label: 'Picking Gudang', status: 'upcoming' },
    { id: 'delivered', label: 'Terkirim & Lunas', status: 'upcoming' },
  ];

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        padding: '1.25rem 1.75rem',
        marginBottom: '1.5rem',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
      }}
    >
      {/* Top row: Back button */}
      <div style={{ marginBottom: '1rem' }}>
        <button
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '9999px',
            padding: '0.35rem 0.85rem',
            fontSize: '0.8rem',
            fontWeight: '600',
            color: '#475569',
            cursor: 'pointer',
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
          }}
        >
          <ChevronLeft size={16} />
          Kembali ke Wilayah
        </button>
      </div>

      {/* Main entity row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem' }}>
          {/* Avatar icon */}
          <div
            style={{
              width: '60px',
              height: '60px',
              borderRadius: '12px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
              fontWeight: '700',
              flexShrink: 0,
              boxShadow: '0 4px 6px -1px rgba(2, 132, 199, 0.25)',
            }}
          >
            BT
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: '700', color: '#0f172a' }}>
                {territoryName}
              </h1>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: '600',
                  color: '#059669',
                  backgroundColor: '#ecfdf5',
                  padding: '0.15rem 0.5rem',
                  borderRadius: '9999px',
                  border: '1px solid #a7f3d0',
                }}
              >
                ● Active Territory
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', marginTop: '0.35rem', color: '#64748b', fontSize: '0.82rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <MapPin size={14} color="#0284c7" />
                Bandung Timur, Jawa Barat
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <Phone size={14} color="#0284c7" />
                (022) 723-4589
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <Mail size={14} color="#0284c7" />
                bandung.timur@routeforce.local
              </span>
            </div>
          </div>
        </div>

        {/* Action icons stack on right */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {[
            { icon: Mail, title: 'Kirim Email Laporan' },
            { icon: Phone, title: 'Telepon Sales Lapangan' },
            { icon: Bookmark, title: 'Simpan Pin Wilayah' },
            { icon: Share2, title: 'Bagikan Data Omset' },
          ].map((act, i) => {
            const Icon = act.icon;
            return (
              <button
                key={i}
                title={act.title}
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#0284c7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <Icon size={15} />
              </button>
            );
          })}

          <div style={{ display: 'flex', gap: '0.35rem', marginLeft: '0.4rem' }}>
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: '#0284c7',
                color: '#fff',
                fontSize: '0.75rem',
                fontWeight: '700',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              in
            </span>
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: '#0f172a',
                color: '#fff',
                fontSize: '0.75rem',
                fontWeight: '700',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              X
            </span>
          </div>
        </div>
      </div>

      {/* Middle row: Metadata grid with light dividers */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '1rem',
          padding: '1rem 0',
          marginTop: '1.25rem',
          borderTop: '1px solid #f1f5f9',
          borderBottom: '1px solid #f1f5f9',
          fontSize: '0.82rem',
        }}
      >
        <div>
          <div style={{ color: '#94a3b8', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: '600' }}>
            Supervisor PIC
          </div>
          <div style={{ fontWeight: '700', color: '#1e293b', marginTop: '0.2rem' }}>
            {staff?.name || 'Siti Supervisor'}
          </div>
        </div>

        <div>
          <div style={{ color: '#94a3b8', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: '600' }}>
            Target Outlet
          </div>
          <div style={{ fontWeight: '700', color: '#1e293b', marginTop: '0.2rem' }}>
            Toko Berkah Jaya
          </div>
        </div>

        <div>
          <div style={{ color: '#94a3b8', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: '600' }}>
            Sales Bertugas
          </div>
          <div style={{ fontWeight: '700', color: '#1e293b', marginTop: '0.2rem' }}>
            Budi Sales
          </div>
        </div>

        <div>
          <div style={{ color: '#94a3b8', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: '600' }}>
            Total Omset
          </div>
          <div style={{ fontWeight: '700', color: '#059669', marginTop: '0.2rem' }}>
            {formatCurrency(totalRevenue)}
          </div>
        </div>

        <div>
          <div style={{ color: '#94a3b8', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: '600' }}>
            Status Gudang
          </div>
          <div style={{ fontWeight: '700', color: '#1e293b', marginTop: '0.2rem' }}>
            Gudang Utama
          </div>
        </div>

        <div>
          <div style={{ color: '#94a3b8', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: '600' }}>
            Periode
          </div>
          <div style={{ fontWeight: '700', color: '#1e293b', marginTop: '0.2rem' }}>
            {period}
          </div>
        </div>

        <div>
          <div style={{ color: '#94a3b8', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: '600' }}>
            Tags Status
          </div>
          <div style={{ display: 'flex', gap: '0.25rem', marginTop: '0.2rem', flexWrap: 'wrap' }}>
            <span style={{ backgroundColor: '#f1f5f9', color: '#475569', fontSize: '0.68rem', padding: '0.1rem 0.35rem', borderRadius: '3px', fontWeight: '600' }}>
              SFA Live
            </span>
            <span style={{ backgroundColor: '#ecfdf5', color: '#059669', fontSize: '0.68rem', padding: '0.1rem 0.35rem', borderRadius: '3px', fontWeight: '600' }}>
              Cov {storeCoverage}%
            </span>
            <span style={{ backgroundColor: '#eff6ff', color: '#2563eb', fontSize: '0.68rem', padding: '0.1rem 0.35rem', borderRadius: '3px', fontWeight: '600' }}>
              High Value
            </span>
          </div>
        </div>
      </div>

      {/* Stepper Pipeline: Chevron Ribbon matching the reference image */}
      <div style={{ marginTop: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: '700', color: '#1e293b' }}>
            Alur Lifecycle Order B2B
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#0284c7', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer' }}>
            <span>Tahap: Verifikasi Supervisor</span>
            <ChevronDown size={14} />
          </div>
        </div>

        {/* Chevron Strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            width: '100%',
            overflowX: 'auto',
            paddingBottom: '0.25rem',
          }}
        >
          {stages.map((stage, idx) => {
            const isDone = stage.status === 'done';
            const isActive = stage.status === 'active';
            const isUpcoming = stage.status === 'upcoming';

            let bgColor = '#f1f5f9';
            let textColor = '#64748b';
            let fontWeight = '500';

            if (isDone) {
              bgColor = '#dcfce7';
              textColor = '#15803d';
              fontWeight = '600';
            } else if (isActive) {
              bgColor = '#15803d'; // Solid dark green from reference
              textColor = '#ffffff';
              fontWeight = '700';
            }

            return (
              <div
                key={stage.id}
                style={{
                  flex: 1,
                  minWidth: '130px',
                  height: '36px',
                  backgroundColor: bgColor,
                  color: textColor,
                  fontSize: '0.75rem',
                  fontWeight: fontWeight,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem',
                  position: 'relative',
                  padding: '0 1rem',
                  marginRight: '3px',
                  clipPath: idx === 0
                    ? 'polygon(0% 0%, calc(100% - 12px) 0%, 100% 50%, calc(100% - 12px) 100%, 0% 100%)'
                    : idx === stages.length - 1
                    ? 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 12px 50%)'
                    : 'polygon(0% 0%, calc(100% - 12px) 0%, 100% 50%, calc(100% - 12px) 100%, 0% 100%, 12px 50%)',
                }}
              >
                {(isDone || isActive) && <Check size={13} strokeWidth={2.8} />}
                <span>{stage.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
