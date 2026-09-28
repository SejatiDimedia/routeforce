import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView } from 'react-native';
import { Map, Navigation, ShoppingBag, RefreshCw, Wifi, WifiOff, LogOut, Banknote } from 'lucide-react';
import RouteScreen from './screens/RouteScreen.jsx';
import CheckinScreen from './screens/CheckinScreen.jsx';
import OrderScreen from './screens/OrderScreen.jsx';
import PaymentScreen from './screens/PaymentScreen.jsx';
import SyncCenterScreen from './screens/SyncCenterScreen.jsx';
import LoginScreen from './screens/LoginScreen.jsx';
import { syncManager } from './lib/syncManager.js';
import { db } from './lib/database.js';

export default function App() {
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem('rf_field_token') || null;
    } catch {
      return null;
    }
  });

  const [staff, setStaff] = useState(() => {
    try {
      const saved = localStorage.getItem('rf_field_staff');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState('routes');
  const [selectedStore, setSelectedStore] = useState(null);
  const [linkedVisit, setLinkedVisit] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [isOnline, setIsOnline] = useState(true);

  // Sync token with syncManager
  useEffect(() => {
    if (token) {
      syncManager.setAuthToken(token);
    }

    const updateSyncState = () => {
      setPendingCount(db.getPendingQueue().length);
      setIsOnline(syncManager.isOnline);
    };

    updateSyncState();
    const unsub = syncManager.subscribe(updateSyncState);
    return unsub;
  }, [token]);

  const handleLoginSuccess = (newToken, newStaff) => {
    setToken(newToken);
    setStaff(newStaff);
    try {
      localStorage.setItem('rf_field_token', newToken);
      localStorage.setItem('rf_field_staff', JSON.stringify(newStaff));
    } catch (e) {
      console.warn('Failed to save session to localStorage:', e);
    }
    syncManager.setAuthToken(newToken);
    setActiveTab('routes');
  };

  const handleLogout = () => {
    setToken(null);
    setStaff(null);
    try {
      localStorage.removeItem('rf_field_token');
      localStorage.removeItem('rf_field_staff');
    } catch (e) {
      console.warn('Failed to clear session from localStorage:', e);
    }
    syncManager.setAuthToken(null);
    setActiveTab('routes');
  };

  const handleStartCheckin = (store) => {
    setSelectedStore(store);
    setActiveTab('checkin');
  };

  const handleStartOrder = (store, visit) => {
    setSelectedStore(store);
    setLinkedVisit(visit);
    setActiveTab('order');
  };

  const handleStartPayment = (store, order = null) => {
    setSelectedStore(store);
    setSelectedOrder(order);
    setActiveTab('payment');
  };

  // If not authenticated, render dedicated LoginScreen
  if (!token) {
    return (
      <SafeAreaView style={styles.container}>
        <LoginScreen onLoginSuccess={handleLoginSuccess} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Top App Bar - Midnight Navy matching admin-dashboard */}
      <View style={styles.topBar}>
        <View style={styles.brandContainer}>
          <Text style={styles.brandTitle}>RouteForce</Text>
          <Text style={styles.brandBadge}>FIELD SFA</Text>
        </View>

        {/* Active Sales Rep Profile Info */}
        <View style={styles.staffContainer}>
          <View style={styles.avatarMini}>
            <Text style={styles.avatarMiniText}>
              {(staff?.name || 'S')[0].toUpperCase()}
            </Text>
          </View>
          <View style={styles.staffInfo}>
            <Text style={styles.staffName} numberOfLines={1}>
              {staff?.name || 'Sales Rep'}
            </Text>
            <Text style={styles.staffTerritory} numberOfLines={1}>
              {staff?.territory_name || 'Bandung Territory'}
            </Text>
          </View>
        </View>

        {/* Right Status Indicators & Logout */}
        <View style={styles.statusIndicator}>
          {isOnline ? (
            <View style={styles.onlineBadge}>
              <Wifi size={11} color="#34d399" />
              <Text style={styles.onlineText}>Online</Text>
            </View>
          ) : (
            <View style={styles.offlineBadge}>
              <WifiOff size={11} color="#fbbf24" />
              <Text style={styles.offlineText}>Offline</Text>
            </View>
          )}

          {pendingCount > 0 && (
            <TouchableOpacity
              style={styles.pendingBadge}
              onPress={() => setActiveTab('sync')}
            >
              <RefreshCw size={11} color="#ffffff" />
              <Text style={styles.pendingText}>{pendingCount}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.logoutBtn}
            onPress={handleLogout}
            title="Log Out / Switch Account"
          >
            <LogOut size={13} color="#fca5a5" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Content Area */}
      <View style={styles.content}>
        {activeTab === 'routes' && (
          <RouteScreen
            staff={staff}
            onNavigateToCheckin={handleStartCheckin}
            onNavigateToOrder={handleStartOrder}
            onNavigateToPayment={handleStartPayment}
          />
        )}
        {activeTab === 'checkin' && (
          <CheckinScreen
            selectedStore={selectedStore}
            staff={staff}
            onBack={() => setActiveTab('routes')}
            onComplete={() => setActiveTab('routes')}
          />
        )}
        {activeTab === 'order' && (
          <OrderScreen
            selectedStore={selectedStore}
            linkedVisit={linkedVisit}
            staff={staff}
            onBack={() => setActiveTab('routes')}
            onComplete={() => setActiveTab('sync')}
            onNavigateToPayment={handleStartPayment}
          />
        )}
        {activeTab === 'payment' && (
          <PaymentScreen
            selectedStore={selectedStore}
            selectedOrder={selectedOrder}
            staff={staff}
            onBack={() => setActiveTab('routes')}
            onComplete={() => setActiveTab('routes')}
          />
        )}
        {activeTab === 'sync' && <SyncCenterScreen />}
      </View>

      {/* Bottom Navigation Tabs - Clean Light Bar */}
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={[styles.navItem, activeTab === 'routes' && styles.navItemActive]}
          onPress={() => setActiveTab('routes')}
        >
          <Map size={20} color={activeTab === 'routes' ? '#0284c7' : '#64748b'} />
          <Text style={[styles.navText, activeTab === 'routes' && styles.navTextActive]}>
            Routes
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'checkin' && styles.navItemActive]}
          onPress={() => setActiveTab('checkin')}
        >
          <Navigation size={20} color={activeTab === 'checkin' ? '#0284c7' : '#64748b'} />
          <Text style={[styles.navText, activeTab === 'checkin' && styles.navTextActive]}>
            Check-in
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'order' && styles.navItemActive]}
          onPress={() => setActiveTab('order')}
        >
          <ShoppingBag size={20} color={activeTab === 'order' ? '#0284c7' : '#64748b'} />
          <Text style={[styles.navText, activeTab === 'order' && styles.navTextActive]}>
            Orders
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'payment' && styles.navItemActive]}
          onPress={() => handleStartPayment(selectedStore, null)}
        >
          <Banknote size={20} color={activeTab === 'payment' ? '#0284c7' : '#64748b'} />
          <Text style={[styles.navText, activeTab === 'payment' && styles.navTextActive]}>
            Payments
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'sync' && styles.navItemActive]}
          onPress={() => setActiveTab('sync')}
        >
          <RefreshCw size={20} color={activeTab === 'sync' ? '#0284c7' : '#64748b'} />
          <Text style={[styles.navText, activeTab === 'sync' && styles.navTextActive]}>
            Sync
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    height: '100%',
    maxHeight: '100%',
    overflow: 'hidden',
    backgroundColor: '#f8fafc',
  },
  topBar: {
    flexShrink: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#0b192c',
    borderBottomWidth: 1,
    borderBottomColor: '#0b192c',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    zIndex: 10,
  },
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.3,
  },
  brandBadge: {
    fontSize: 8.5,
    fontWeight: '700',
    backgroundColor: '#0284c7',
    color: '#ffffff',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    letterSpacing: 0.5,
  },
  staffContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: 160,
  },
  avatarMini: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMiniText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  staffInfo: {
    flex: 1,
  },
  staffName: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  staffTerritory: {
    color: '#94a3b8',
    fontSize: 9,
    fontWeight: '500',
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 10,
  },
  onlineText: {
    color: '#34d399',
    fontSize: 10,
    fontWeight: '700',
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 10,
  },
  offlineText: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '700',
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#d97706',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  pendingText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '800',
  },
  logoutBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    padding: 5,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    backgroundColor: '#f8fafc',
  },
  bottomNav: {
    flexShrink: 0,
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    zIndex: 10,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  navItemActive: {
    opacity: 1,
  },
  navText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
  },
  navTextActive: {
    color: '#0284c7',
    fontWeight: '700',
  },
});
