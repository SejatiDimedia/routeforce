import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { MapPin, Navigation, ShoppingCart, CheckCircle, Clock } from 'lucide-react';
import { db } from '../lib/database.js';

export default function RouteScreen({ onNavigateToCheckin, onNavigateToOrder }) {
  const [stores, setStores] = useState([]);
  const [visits, setVisits] = useState([]);

  useEffect(() => {
    setStores(db.getStores());
    setVisits(db.getVisits());
  }, []);

  const getStoreVisitStatus = (storeId) => {
    const visit = visits.find((v) => v.store_id === storeId);
    if (!visit) return null;
    return visit;
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Rute Toko Hari Ini</Text>
        <Text style={styles.subtitle}>{stores.length} toko dalam jadwal kunjungan</Text>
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
                    <MapPin size={14} color="#94a3b8" />
                    <Text style={styles.storeAddress}>{store.address}</Text>
                  </View>
                </View>
                {isVisited ? (
                  <View style={styles.statusVisited}>
                    <CheckCircle size={16} color="#10b981" />
                    <Text style={styles.statusVisitedText}>Visited</Text>
                  </View>
                ) : (
                  <View style={styles.statusPending}>
                    <Clock size={14} color="#f59e0b" />
                    <Text style={styles.statusPendingText}>Belum</Text>
                  </View>
                )}
              </View>

              <View style={styles.metaRow}>
                <Text style={styles.metaText}>
                  Limit Kredit: Rp {Number(store.credit_limit).toLocaleString('id-ID')}
                </Text>
                <Text style={styles.metaText}>
                  GPS: {store.latitude.toFixed(4)}, {store.longitude.toFixed(4)}
                </Text>
              </View>

              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.btn, styles.btnCheckin, isVisited && styles.btnDisabled]}
                  onPress={() => onNavigateToCheckin(store)}
                >
                  <Navigation size={16} color="#ffffff" />
                  <Text style={styles.btnText}>{isVisited ? 'Sudah Check-in' : 'Check-in GPS'}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.btn, styles.btnOrder]}
                  onPress={() => onNavigateToOrder(store, visit)}
                >
                  <ShoppingCart size={16} color="#ffffff" />
                  <Text style={styles.btnText}>Buat Order</Text>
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
    padding: 16,
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#f8fafc',
  },
  subtitle: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 2,
  },
  list: {
    gap: 14,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  storeBadge: {
    backgroundColor: '#3b82f6',
    width: 28,
    height: 28,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  storeInfo: {
    flex: 1,
  },
  storeName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#f1f5f9',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  storeAddress: {
    fontSize: 12,
    color: '#94a3b8',
  },
  statusVisited: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusVisitedText: {
    fontSize: 11,
    color: '#10b981',
    fontWeight: '600',
  },
  statusPending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusPendingText: {
    fontSize: 11,
    color: '#f59e0b',
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    marginTop: 10,
    paddingTop: 8,
  },
  metaText: {
    fontSize: 11,
    color: '#64748b',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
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
    backgroundColor: '#0284c7',
  },
  btnOrder: {
    backgroundColor: '#2563eb',
  },
  btnDisabled: {
    backgroundColor: '#334155',
    opacity: 0.6,
  },
  btnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
});
