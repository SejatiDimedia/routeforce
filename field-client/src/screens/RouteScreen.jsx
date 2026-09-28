import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { MapPin, Navigation, ShoppingCart, CheckCircle, Clock, Banknote } from 'lucide-react';
import { db } from '../lib/database.js';
import { formatCurrency } from '../lib/formatters.js';

export default function RouteScreen({ staff, onNavigateToCheckin, onNavigateToOrder, onNavigateToPayment }) {
  const [stores, setStores] = useState([]);
  const [visits, setVisits] = useState([]);

  useEffect(() => {
    setStores(db.getStores(staff?.id));
    setVisits(db.getVisits());

    // Sync latest routes from server if online and token is available
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('rf_field_token') : null;
    if (token) {
      fetch('/api/v1/routes/today', {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && Array.isArray(data.stores)) {
            db.syncStores(data.stores);
            setStores(db.getStores(staff?.id));
          }
        })
        .catch((err) => {
          console.warn('Could not sync routes from server, using offline cache:', err);
        });
    }
  }, [staff?.id]);

  const getStoreVisitStatus = (storeId) => {
    const visit = visits.find((v) => v.store_id === storeId);
    if (!visit) return null;
    return visit;
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <View style={styles.header}>
        <Text style={styles.title}>Today's Store Route</Text>
        <Text style={styles.subtitle}>
          {stores.length} store{stores.length !== 1 ? 's' : ''} scheduled for visit • {staff?.territory_name || 'Bandung Territory'}
        </Text>
      </View>

      <View style={styles.list}>
        {stores.map((store, index) => {
          const visit = getStoreVisitStatus(store.id);
          const isVisited = !!visit;

          return (
            <View key={store.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.storeBadge}>
                  <Text style={styles.badgeText}>#{index + 1}</Text>
                </View>
                <View style={styles.storeInfo}>
                  <Text style={styles.storeName}>{store.name}</Text>
                  <View style={styles.addressRow}>
                    <MapPin size={13} color="#0284c7" />
                    <Text style={styles.storeAddress}>{store.address}</Text>
                  </View>
                </View>
                {isVisited ? (
                  <View style={styles.statusVisited}>
                    <CheckCircle size={14} color="#059669" />
                    <Text style={styles.statusVisitedText}>Visited</Text>
                  </View>
                ) : (
                  <View style={styles.statusPending}>
                    <Clock size={13} color="#d97706" />
                    <Text style={styles.statusPendingText}>Pending</Text>
                  </View>
                )}
              </View>

              <View style={styles.metaRow}>
                <Text style={styles.metaText}>
                  Credit Limit: <Text style={styles.metaHighlight}>{formatCurrency(store.credit_limit)}</Text>
                </Text>
                <Text style={styles.metaText}>
                  GPS: {store.latitude.toFixed(4)}, {store.longitude.toFixed(4)}
                </Text>
              </View>

              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.btn, isVisited ? styles.btnCheckinDone : styles.btnCheckin]}
                  onPress={() => onNavigateToCheckin(store)}
                  disabled={isVisited}
                >
                  <Navigation size={14} color={isVisited ? '#64748b' : '#0284c7'} />
                  <Text style={[styles.btnText, isVisited ? styles.btnTextDone : styles.btnTextCheckin]}>
                    {isVisited ? 'Visited' : 'Check-in'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.btn, styles.btnOrder]}
                  onPress={() => onNavigateToOrder(store, visit)}
                >
                  <ShoppingCart size={14} color="#ffffff" />
                  <Text style={styles.btnOrderText}>Order</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.btn, styles.btnCollect]}
                  onPress={() => onNavigateToPayment?.(store)}
                >
                  <Banknote size={14} color="#059669" />
                  <Text style={styles.btnCollectText}>Collect</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 32,
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
  },
  list: {
    gap: 14,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  storeBadge: {
    backgroundColor: '#eff6ff',
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  badgeText: {
    color: '#0284c7',
    fontWeight: '800',
    fontSize: 12,
  },
  storeInfo: {
    flex: 1,
  },
  storeName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  storeAddress: {
    fontSize: 12,
    color: '#64748b',
  },
  statusVisited: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusVisitedText: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '700',
  },
  statusPending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusPendingText: {
    fontSize: 11,
    color: '#d97706',
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    marginTop: 12,
    paddingTop: 10,
  },
  metaText: {
    fontSize: 11,
    color: '#64748b',
  },
  metaHighlight: {
    color: '#0f172a',
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  btnCheckin: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  btnCheckinDone: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  btnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  btnTextCheckin: {
    color: '#0284c7',
  },
  btnTextDone: {
    color: '#64748b',
  },
  btnOrder: {
    backgroundColor: '#0284c7',
  },
  btnOrderText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  btnCollect: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  btnCollectText: {
    color: '#059669',
    fontSize: 13,
    fontWeight: '700',
  },
});
