import React, { useState, useEffect, useRef } from 'react';
import {
    Bell,
    CheckCircle2,
    XCircle,
    FileText,
    AlertTriangle,
    Mail,
    Send,
    MessageSquare,
    Check,
    ShoppingBag,
} from 'lucide-react';

import {
    getNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
} from '../services/api.js';

export default function NotificationBell({ onSelectOrder }) {
    const [isOpen, setIsOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const dropdownRef = useRef(null);

    const fetchList = async () => {
        try {
            const data = await getNotifications(30);
            setNotifications(data.items || []);
            setUnreadCount(data.unreadCount || 0);
        } catch {
            // notification-service mungkin sedang standby
        }
    };

    useEffect(() => {
        fetchList();
        // Polling setiap 5 detik agar notifikasi order baru otomatis muncul
        const timer = setInterval(fetchList, 5000);
        return () => clearInterval(timer);
    }, []);

    // Tutup dropdown jika klik di luar
    useEffect(() => {
        function handleClickOutside(event) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        }
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    const handleMarkAsRead = async (id, e) => {
        e?.stopPropagation();
        try {
            await markNotificationAsRead(id);
            setNotifications((prev) =>
                prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
            );
            setUnreadCount((prev) => Math.max(0, prev - 1));
        } catch (err) {
            console.error(err);
        }
    };

    const handleMarkAllAsRead = async () => {
        try {
            setLoading(true);
            await markAllNotificationsAsRead();
            setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
            setUnreadCount(0);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const getNotificationIcon = (type) => {
        switch (type) {
            case 'order_created':
                return <ShoppingBag size={16} color="#38bdf8" />;
            case 'order_confirmed':
                return <CheckCircle2 size={16} color="#10b981" />;
            case 'order_rejected':
                return <XCircle size={16} color="#ef4444" />;
            case 'invoice_generated':
                return <FileText size={16} color="#38bdf8" />;
            case 'credit_risk_alert':
                return <AlertTriangle size={16} color="#f59e0b" />;
            default:
                return <Bell size={16} color="#94a3b8" />;
        }
    };

    const getChannelBadge = (channel) => {
        switch (channel) {
            case 'email':
                return (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.65rem', color: '#38bdf8', backgroundColor: 'rgba(56, 189, 248, 0.12)', padding: '2px 6px', borderRadius: '4px' }}>
                        <Mail size={10} /> Email (Mailpit)
                    </span>
                );
            case 'whatsapp':
                return (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.65rem', color: '#22c55e', backgroundColor: 'rgba(34, 197, 94, 0.12)', padding: '2px 6px', borderRadius: '4px' }}>
                        <MessageSquare size={10} /> WhatsApp (Mock)
                    </span>
                );
            case 'telegram':
                return (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.65rem', color: '#06b6d4', backgroundColor: 'rgba(6, 182, 212, 0.12)', padding: '2px 6px', borderRadius: '4px' }}>
                        <Send size={10} /> Telegram (Mock)
                    </span>
                );
            default:
                return null;
        }
    };

    const formatTime = (isoString) => {
        if (!isoString) return '';
        const date = new Date(isoString);
        const now = new Date();
        const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
        if (diffSec < 60) return `${diffSec}s ago`;
        const diffMin = Math.floor(diffSec / 60);
        if (diffMin < 60) return `${diffMin}m ago`;
        const diffHour = Math.floor(diffMin / 60);
        if (diffHour < 24) return `${diffHour}h ago`;
        return date.toLocaleDateString();
    };

    return (
        <div style={{ position: 'relative' }} ref={dropdownRef}>
            {/* Tombol Bell Icon */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                title="Notifications"
                style={{
                    backgroundColor: isOpen ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                    color: unreadCount > 0 ? '#ffffff' : '#94a3b8',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    width: '32px',
                    height: '32px',
                    borderRadius: '6px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    position: 'relative',
                    transition: 'all 0.15s ease',
                }}
            >
                <Bell size={15} />
                {unreadCount > 0 && (
                    <span
                        style={{
                            position: 'absolute',
                            top: '-4px',
                            right: '-4px',
                            backgroundColor: '#ef4444',
                            color: '#ffffff',
                            fontSize: '0.65rem',
                            fontWeight: '700',
                            padding: '1px 5px',
                            borderRadius: '9999px',
                            lineHeight: 1,
                            border: '2px solid #090d16',
                        }}
                    >
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </button>

            {/* Dropdown Popover */}
            {isOpen && (
                <div
                    style={{
                        position: 'absolute',
                        top: '42px',
                        right: 0,
                        width: '380px',
                        maxHeight: '480px',
                        backgroundColor: '#0f172a',
                        border: '1px solid rgba(255, 255, 255, 0.12)',
                        borderRadius: '10px',
                        boxShadow: '0 12px 28px rgba(0, 0, 0, 0.5)',
                        display: 'flex',
                        flexDirection: 'column',
                        zIndex: 100,
                        overflow: 'hidden',
                    }}
                >
                    {/* Header */}
                    <div
                        style={{
                            padding: '0.75rem 1rem',
                            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            backgroundColor: '#0b1120',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ fontSize: '0.85rem', fontWeight: '700', color: '#f1f5f9' }}>
                                Notifications
                            </span>
                            {unreadCount > 0 && (
                                <span
                                    style={{
                                        fontSize: '0.7rem',
                                        fontWeight: '600',
                                        color: '#ef4444',
                                        backgroundColor: 'rgba(239, 68, 68, 0.15)',
                                        padding: '1px 6px',
                                        borderRadius: '4px',
                                    }}
                                >
                                    {unreadCount} unread
                                </span>
                            )}
                        </div>

                        {unreadCount > 0 && (
                            <button
                                onClick={handleMarkAllAsRead}
                                disabled={loading}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    color: '#38bdf8',
                                    fontSize: '0.75rem',
                                    fontWeight: '600',
                                    cursor: 'pointer',
                                    padding: '2px 4px',
                                }}
                            >
                                Mark all read
                            </button>
                        )}
                    </div>

                    {/* List Notifikasi */}
                    <div
                        style={{
                            overflowY: 'auto',
                            flex: 1,
                            maxHeight: '400px',
                        }}
                    >
                        {notifications.length === 0 ? (
                            <div
                                style={{
                                    padding: '2.5rem 1rem',
                                    textAlign: 'center',
                                    color: '#64748b',
                                    fontSize: '0.8rem',
                                }}
                            >
                                <Bell size={28} style={{ opacity: 0.3, margin: '0 auto 0.5rem auto' }} />
                                <p style={{ margin: 0 }}>Belum ada notifikasi.</p>
                                <p style={{ margin: '4px 0 0 0', fontSize: '0.72rem' }}>
                                    Notifikasi akan muncul saat order diapprove/direject.
                                </p>
                            </div>
                        ) : (
                            notifications.map((item) => (
                                <div
                                    key={item.id}
                                    onClick={() => {
                                        if (!item.isRead) handleMarkAsRead(item.id);
                                        if (item.orderId && onSelectOrder) onSelectOrder(item.orderId);
                                    }}
                                    style={{
                                        padding: '0.75rem 1rem',
                                        borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                                        backgroundColor: item.isRead ? 'transparent' : 'rgba(56, 189, 248, 0.04)',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        gap: '0.75rem',
                                        alignItems: 'flex-start',
                                        transition: 'background-color 0.15s ease',
                                    }}
                                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.04)')}
                                    onMouseLeave={(e) =>
                                    (e.currentTarget.style.backgroundColor = item.isRead
                                        ? 'transparent'
                                        : 'rgba(56, 189, 248, 0.04)')
                                    }
                                >
                                    {/* Icon */}
                                    <div style={{ marginTop: '2px', flexShrink: 0 }}>
                                        {getNotificationIcon(item.type)}
                                    </div>

                                    {/* Konten */}
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '0.5rem',
                                                marginBottom: '2px',
                                            }}
                                        >
                                            <span
                                                style={{
                                                    fontSize: '0.8rem',
                                                    fontWeight: item.isRead ? '600' : '700',
                                                    color: item.isRead ? '#cbd5e1' : '#ffffff',
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                {item.title}
                                            </span>
                                            <span style={{ fontSize: '0.68rem', color: '#64748b', flexShrink: 0 }}>
                                                {formatTime(item.createdAt)}
                                            </span>
                                        </div>

                                        <p
                                            style={{
                                                margin: 0,
                                                fontSize: '0.74rem',
                                                color: '#94a3b8',
                                                lineHeight: 1.35,
                                            }}
                                        >
                                            {item.message}
                                        </p>

                                        <div
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.5rem',
                                                marginTop: '6px',
                                            }}
                                        >
                                            {getChannelBadge(item.channel)}
                                            {item.orderId && (
                                                <span
                                                    style={{
                                                        fontSize: '0.65rem',
                                                        color: '#94a3b8',
                                                        fontFamily: 'monospace',
                                                    }}
                                                >
                                                    #{item.orderId.slice(0, 8)}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Mark as read indicator */}
                                    {!item.isRead && (
                                        <button
                                            onClick={(e) => handleMarkAsRead(item.id, e)}
                                            title="Mark as read"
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
                                            <Check size={13} />
                                        </button>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
