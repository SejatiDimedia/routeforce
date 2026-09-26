import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView } from 'react-native';
import { Map, Navigation, ShoppingBag, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import RouteScreen from './screens/RouteScreen.jsx';
import CheckinScreen from './screens/CheckinScreen.jsx';
import OrderScreen from './screens/OrderScreen.jsx';
import SyncCenterScreen from './screens/SyncCenterScreen.jsx';
import { syncManager } from './lib/syncManager.js';
import { db } from './lib/database.js';

export default function App() {
  const [activeTab, setActiveTab] = useState('routes');
  const [selectedStore, setSelectedStore] = useState(null);
  const [linkedVisit, setLinkedVisit] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [isOnline, setIsOnline] = useState(true);

  // Auto authenticate as sales rep for testing/production field use
  useEffect(() => {
    const autoLogin = async () => {
      try {
        const res = await fetch('/api/v1/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'sales@routeforce.local', password: 'Password123!' }),
        });
        const data = await res.json();
        const token = data.Token || data.token;
        if (token) {
          syncManager.setAuthToken(token);
        }
      } catch (err) {
        console.warn('Backend login warning (offline mode):', err.message);
      }
    };
    autoLogin();

    const updateSyncState = () => {
      setPendingCount(db.getPendingQueue().length);
      setIsOnline(syncManager.isOnline);
    };

    updateSyncState();
    const unsub = syncManager.subscribe(updateSyncState);
    return unsub;
  }, []);

  const handleStartCheckin = (store) => {
    setSelectedStore(store);
    setActiveTab('checkin');
  };

  const handleStartOrder = (store, visit) => {
    setSelectedStore(store);
    setLinkedVisit(visit);
    setActiveTab('order');
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Top App Bar */}
      <View style={styles.topBar}>
        <View style={styles.brandContainer}>
          <Text style={styles.brandTitle}>RouteForce</Text>
          <Text style={styles.brandBadge}>FIELD SFA</Text>
        </View>

        <View style={styles.statusIndicator}>
          {isOnline ? (
            <View style={styles.onlineBadge}>
              <Wifi size={12} color="#10b981" />
              <Text style={styles.onlineText}>Online</Text>
            </View>
          ) : (
            <View style={styles.offlineBadge}>
              <WifiOff size={12} color="#f59e0b" />
              <Text style={styles.offlineText}>Offline</Text>
            </View>
          )}

          {pendingCount > 0 && (
            <TouchableOpacity
              style={styles.pendingBadge}
              onPress={() => setActiveTab('sync')}
            >
              <RefreshCw size={10} color="#ffffff" />
              <Text style={styles.pendingText}>{pendingCount}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Main Content Area */}
      <View style={styles.content}>
        {activeTab === 'routes' && (
          <RouteScreen
            onNavigateToCheckin={handleStartCheckin}
            onNavigateToOrder={handleStartOrder}
          />
        )}
        {activeTab === 'checkin' && (
          <CheckinScreen
            selectedStore={selectedStore}
            onBack={() => setActiveTab('routes')}
            onComplete={() => setActiveTab('routes')}
          />
        )}
        {activeTab === 'order' && (
          <OrderScreen
            selectedStore={selectedStore}
            linkedVisit={linkedVisit}
            onBack={() => setActiveTab('routes')}
            onComplete={() => setActiveTab('sync')}
          />
        )}
        {activeTab === 'sync' && <SyncCenterScreen />}
      </View>

      {/* Bottom Navigation Tabs */}
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={[styles.navItem, activeTab === 'routes' && styles.navItemActive]}
          onPress={() => setActiveTab('routes')}
        >
          <Map size={20} color={activeTab === 'routes' ? '#38bdf8' : '#64748b'} />
          <Text style={[styles.navText, activeTab === 'routes' && styles.navTextActive]}>
            Rute
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'checkin' && styles.navItemActive]}
          onPress={() => setActiveTab('checkin')}
        >
          <Navigation size={20} color={activeTab === 'checkin' ? '#38bdf8' : '#64748b'} />
          <Text style={[styles.navText, activeTab === 'checkin' && styles.navTextActive]}>
            Check-in
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'order' && styles.navItemActive]}
          onPress={() => setActiveTab('order')}
        >
          <ShoppingBag size={20} color={activeTab === 'order' ? '#38bdf8' : '#64748b'} />
          <Text style={[styles.navText, activeTab === 'order' && styles.navTextActive]}>
            Order
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'sync' && styles.navItemActive]}
          onPress={() => setActiveTab('sync')}
        >
          <RefreshCw size={20} color={activeTab === 'sync' ? '#38bdf8' : '#64748b'} />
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
    backgroundColor: '#0f172a',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#1e293b',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#f8fafc',
  },
  brandBadge: {
    fontSize: 9,
    fontWeight: '700',
    backgroundColor: '#2563eb',
    color: '#ffffff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    letterSpacing: 0.5,
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  onlineText: {
    color: '#10b981',
    fontSize: 11,
    fontWeight: '600',
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  offlineText: {
    color: '#f59e0b',
    fontSize: 11,
    fontWeight: '600',
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f59e0b',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 10,
  },
  pendingText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  content: {
    flex: 1,
    backgroundColor: '#1e293b',
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#0f172a',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingVertical: 10,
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
    color: '#38bdf8',
    fontWeight: '700',
  },
});
