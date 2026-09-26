import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { Navigation, MapPin, CheckCircle, Smartphone, ArrowLeft } from 'lucide-react';
import { generateULID } from '../lib/ulid.js';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';

export default function CheckinScreen({ selectedStore, onBack, onComplete }) {
  const [store, setStore] = useState(selectedStore || db.getStores()[0]);
  const [currentULID, setCurrentULID] = useState(generateULID());
  const [gpsCoords, setGpsCoords] = useState({ lat: store?.latitude || -6.8912, lng: store?.longitude || 107.5982 });
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    if (selectedStore) {
      setStore(selectedStore);
      setGpsCoords({ lat: selectedStore.latitude, lng: selectedStore.longitude });
    }
  }, [selectedStore]);

  const handlePerformCheckin = () => {
    const visitData = {
      id: currentULID,
      store_id: store.id,
      sales_rep_id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
      checkin_at_client: new Date().toISOString(),
      checkin_lat: gpsCoords.lat,
      checkin_lng: gpsCoords.lng,
    };

    const saved = db.createVisit(visitData);
    setIsSuccess(true);

    // If online, immediately trigger background sync
    if (syncManager.isOnline) {
      syncManager.triggerSync();
    }

    setTimeout(() => {
      onComplete?.(saved);
    }, 1200);
  };

  return (
    <ScrollView style={styles.container}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <ArrowLeft size={16} color="#94a3b8" />
        <Text style={styles.backBtnText}>Kembali ke Rute</Text>
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Check-in Toko (GPS)</Text>
        <Text style={styles.subtitle}>Verifikasi kehadiran di lokasi toko menggunakan GPS perangkat</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Toko Tujuan</Text>
        <Text style={styles.storeName}>{store?.name}</Text>
        <Text style={styles.storeAddress}>{store?.address}</Text>

        <View style={styles.divider} />

        <View style={styles.infoRow}>
          <View style={styles.infoCol}>
            <Text style={styles.infoLabel}>Client Generated ULID</Text>
            <View style={styles.ulidBox}>
              <Smartphone size={14} color="#38bdf8" />
              <Text style={styles.ulidText}>{currentULID}</Text>
            </View>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.infoRow}>
          <View style={styles.infoCol}>
            <Text style={styles.infoLabel}>Koordinat Lokasi Toko</Text>
            <Text style={styles.coordText}>
              Lat: {store?.latitude} | Lng: {store?.longitude}
            </Text>
          </View>
          <View style={styles.infoCol}>
            <Text style={styles.infoLabel}>GPS Perangkat Anda</Text>
            <Text style={[styles.coordText, { color: '#10b981' }]}>
              Lat: {gpsCoords.lat} | Lng: {gpsCoords.lng}
            </Text>
          </View>
        </View>
      </View>

      {isSuccess ? (
        <View style={styles.successBanner}>
          <CheckCircle size={22} color="#10b981" />
          <View style={{ flex: 1 }}>
            <Text style={styles.successTitle}>Check-in Berhasil Dicatat!</Text>
            <Text style={styles.successDesc}>
              Tersimpan di SQLite offline lokal ({currentULID}). Menunggu sinkronisasi ke server.
            </Text>
          </View>
        </View>
      ) : (
        <TouchableOpacity style={styles.checkinBtn} onPress={handlePerformCheckin}>
          <Navigation size={18} color="#ffffff" />
          <Text style={styles.checkinBtnText}>Konfirmasi Check-in Sekarang</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
  },
  backBtnText: {
    color: '#94a3b8',
    fontSize: 14,
  },
  header: {
    marginBottom: 20,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#f8fafc',
  },
  subtitle: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 4,
  },
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 20,
  },
  label: {
    fontSize: 12,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  storeName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#f8fafc',
    marginTop: 4,
  },
  storeAddress: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#1e293b',
    marginVertical: 14,
  },
  infoRow: {
    gap: 12,
  },
  infoCol: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 6,
  },
  ulidBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.2)',
  },
  ulidText: {
    color: '#38bdf8',
    fontFamily: 'monospace',
    fontSize: 12,
    fontWeight: '600',
  },
  coordText: {
    fontSize: 13,
    color: '#cbd5e1',
    fontWeight: '500',
  },
  checkinBtn: {
    backgroundColor: '#0284c7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    borderRadius: 10,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  checkinBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  successBanner: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: '#10b981',
    padding: 16,
    borderRadius: 10,
  },
  successTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#10b981',
  },
  successDesc: {
    fontSize: 12,
    color: '#a7f3d0',
    marginTop: 2,
  },
});
