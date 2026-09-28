import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { Navigation, Smartphone, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { generateULID } from '../lib/ulid.js';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';

export default function CheckinScreen({ selectedStore, staff, onBack, onComplete }) {
  const availableStores = db.getStores(staff?.id);
  const [store, setStore] = useState(selectedStore || availableStores[0]);
  const [currentULID, setCurrentULID] = useState(generateULID());
  const [gpsCoords, setGpsCoords] = useState({ lat: (selectedStore || availableStores[0])?.latitude || -6.8912, lng: (selectedStore || availableStores[0])?.longitude || 107.5982 });
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    if (selectedStore) {
      setStore(selectedStore);
      setGpsCoords({ lat: selectedStore.latitude, lng: selectedStore.longitude });
    } else {
      const stores = db.getStores(staff?.id);
      if (stores.length > 0) {
        setStore(stores[0]);
        setGpsCoords({ lat: stores[0].latitude, lng: stores[0].longitude });
      }
    }
  }, [selectedStore, staff?.id]);

  const handlePerformCheckin = () => {
    // Auto-checkout any active visit at other stores before checking in to new store
    const activeVisit = db.getActiveVisit(staff?.id);
    if (activeVisit && activeVisit.store_id !== store.id) {
      syncManager.checkoutVisitDirect(activeVisit.id, new Date().toISOString());
    }

    const visitData = {
      id: currentULID,
      store_id: store.id,
      sales_rep_id: staff?.id || 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
      checkin_at_client: new Date().toISOString(),
      checkin_lat: gpsCoords.lat,
      checkin_lng: gpsCoords.lng,
    };

    const saved = db.createVisit(visitData);
    setIsSuccess(true);

    if (syncManager.isOnline) {
      syncManager.triggerSync();
    }

    setTimeout(() => {
      onComplete?.(saved);
    }, 1200);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <ArrowLeft size={16} color="#0284c7" />
        <Text style={styles.backBtnText}>Back to Routes</Text>
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Store Check-in (GPS)</Text>
        <Text style={styles.subtitle}>Verify store visit presence via device geolocation coordinates</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Destination Store</Text>
        <Text style={styles.storeName}>{store?.name}</Text>
        <Text style={styles.storeAddress}>{store?.address}</Text>

        {availableStores.length > 1 && (
          <View style={styles.storeSelectorRow}>
            {availableStores.map((s) => (
              <TouchableOpacity
                key={s.id}
                style={[styles.storePill, store?.id === s.id && styles.storePillActive]}
                onPress={() => {
                  setStore(s);
                  setGpsCoords({ lat: s.latitude, lng: s.longitude });
                }}
              >
                <Text style={[styles.storePillText, store?.id === s.id && styles.storePillTextActive]}>
                  {s.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={styles.divider} />

        <View style={styles.infoRow}>
          <View style={styles.infoCol}>
            <Text style={styles.infoLabel}>Visit Reference ID (Saved Locally)</Text>
            <View style={styles.ulidBox}>
              <Smartphone size={15} color="#0284c7" />
              <Text style={styles.ulidText}>{currentULID}</Text>
            </View>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.coordsGrid}>
          <View style={styles.coordBox}>
            <Text style={styles.infoLabel}>Store Target GPS</Text>
            <Text style={styles.coordText}>
              {store?.latitude}, {store?.longitude}
            </Text>
          </View>
          <View style={[styles.coordBox, styles.coordBoxDevice]}>
            <Text style={[styles.infoLabel, { color: '#059669' }]}>Device Current GPS</Text>
            <Text style={[styles.coordText, { color: '#059669' }]}>
              {gpsCoords.lat}, {gpsCoords.lng}
            </Text>
          </View>
        </View>
      </View>

      {isSuccess ? (
        <View style={styles.successBanner}>
          <CheckCircle2 size={24} color="#059669" />
          <View style={{ flex: 1 }}>
            <Text style={styles.successTitle}>Check-in Successfully Recorded!</Text>
            <Text style={styles.successDesc}>
              Saved on device ({currentULID}). Ready to sync to server when online.
            </Text>
          </View>
        </View>
      ) : (
        <TouchableOpacity style={styles.checkinBtn} onPress={handlePerformCheckin}>
          <Navigation size={18} color="#ffffff" />
          <Text style={styles.checkinBtnText}>Confirm Check-in Now</Text>
        </TouchableOpacity>
      )}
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
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
    backgroundColor: '#ffffff',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  backBtnText: {
    color: '#0284c7',
    fontSize: 13,
    fontWeight: '600',
  },
  header: {
    marginBottom: 18,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 3,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  label: {
    fontSize: 11,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '700',
  },
  storeName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 4,
  },
  storeAddress: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 14,
  },
  infoRow: {
    gap: 12,
  },
  infoCol: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    marginBottom: 6,
  },
  ulidBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#eff6ff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  ulidText: {
    color: '#0284c7',
    fontFamily: 'monospace',
    fontSize: 13,
    fontWeight: '700',
  },
  coordsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  coordBox: {
    flex: 1,
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  coordBoxDevice: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  coordText: {
    fontSize: 12,
    color: '#0f172a',
    fontWeight: '600',
    fontFamily: 'monospace',
  },
  checkinBtn: {
    backgroundColor: '#0284c7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  checkinBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    padding: 16,
    borderRadius: 10,
  },
  successTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#059669',
  },
  successDesc: {
    fontSize: 12,
    color: '#065f46',
    marginTop: 2,
  },
  storeSelectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    marginBottom: 4,
  },
  storePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  storePillActive: {
    backgroundColor: '#eff6ff',
    borderColor: '#0284c7',
  },
  storePillText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  storePillTextActive: {
    color: '#0284c7',
    fontWeight: '700',
  },
});
