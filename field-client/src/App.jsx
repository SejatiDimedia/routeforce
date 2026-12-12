import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView } from 'react-native';
import { Map, Navigation, ShoppingBag, RefreshCw, Banknote } from 'lucide-react';
import RouteScreen from './screens/RouteScreen.jsx';
import CheckinScreen from './screens/CheckinScreen.jsx';
import OrderScreen from './screens/OrderScreen.jsx';
import PaymentScreen from './screens/PaymentScreen.jsx';
import SyncCenterScreen from './screens/SyncCenterScreen.jsx';
import LoginScreen from './screens/LoginScreen.jsx';
import FieldHeader from './components/FieldHeader.jsx';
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
      setIsOnline(syncManager.isOnline && window.navigator.onLine);
    };

    updateSyncState();
    const unsubscribe = syncManager.subscribe(updateSyncState);
    window.addEventListener('online', updateSyncState);
    window.addEventListener('offline', updateSyncState);
    return () => {
      unsubscribe();
      window.removeEventListener('online', updateSyncState);
      window.removeEventListener('offline', updateSyncState);
    };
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
      <FieldHeader staff={staff} isOnline={isOnline} onLogout={handleLogout} />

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
          accessibilityRole="button"
          accessibilityLabel={pendingCount ? `Sync, ${pendingCount} pending` : 'Sync'}
        >
          <View>
            <RefreshCw size={20} color={activeTab === 'sync' ? '#0284c7' : '#64748b'} />
            {pendingCount > 0 && (
              <Text style={styles.syncCount}>{pendingCount > 99 ? '99+' : pendingCount}</Text>
            )}
          </View>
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
  syncCount: {
    position: 'absolute',
    top: -4,
    left: 15,
    minWidth: 15,
    paddingHorizontal: 3,
    borderRadius: 8,
    backgroundColor: '#fef3c7',
    color: '#78350f',
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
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
