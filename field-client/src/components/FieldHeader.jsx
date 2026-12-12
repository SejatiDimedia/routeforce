import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, LogOut, WifiOff } from 'lucide-react';
import './FieldHeader.css';

export default function FieldHeader({ staff, isOnline, onLogout }) {
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef(null);
  const triggerRef = useRef(null);
  const accountId = useId();
  const staffName = staff?.name || 'Sales Rep';

  useEffect(() => {
    if (!accountOpen) return;

    const closeOutside = (event) => {
      if (!accountRef.current?.contains(event.target)) setAccountOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setAccountOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [accountOpen]);

  return (
    <>
      <header className="field-header">
        <div className="field-header-brand">
          <img src="/routeforce-logo.png" alt="" width={26} height={26} />
          <span>Route<span className="field-header-brand-accent">Force</span></span>
        </div>

        <div className="field-account" ref={accountRef}>
          <button
            type="button"
            className="field-account-trigger"
            ref={triggerRef}
            aria-label={`Account options for ${staffName}`}
            aria-expanded={accountOpen}
            aria-controls={accountId}
            onClick={() => setAccountOpen((open) => !open)}
          >
            <span className="field-account-avatar" aria-hidden="true">{staffName[0].toUpperCase()}</span>
            <span className="field-account-name">{staffName}</span>
            <ChevronDown size={15} aria-hidden="true" />
          </button>

          <div className="field-account-dropdown" id={accountId} hidden={!accountOpen}>
            <div className="field-account-details">
              <strong>{staffName}</strong>
              <span>{staff?.territory_name || 'Bandung Territory'}</span>
            </div>
            <button type="button" className="field-account-logout" onClick={onLogout}>
              <LogOut size={16} aria-hidden="true" />
              Log out
            </button>
          </div>
        </div>
      </header>

      {!isOnline && (
        <div className="field-offline-banner" role="status">
          <WifiOff size={16} aria-hidden="true" />
          <span><strong>Offline.</strong> Reconnect to sync pending changes.</span>
        </div>
      )}
    </>
  );
}
