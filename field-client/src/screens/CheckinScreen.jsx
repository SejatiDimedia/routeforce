import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { Navigation, Smartphone, ArrowLeft, CheckCircle2, LocateFixed, MapPin, RefreshCw, AlertCircle } from 'lucide-react';
import { generateULID } from '../lib/ulid.js';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';

export default function CheckinScreen({ selectedStore, staff, onBack, onComplete }) {
  const availableStores = db.getStores(staff?.id);
  const [store, setStore] = useState(selectedStore || availableStores[0]);
  const [currentULID, setCurrentULID] = useState(generateULID());
  const [gpsCoords, setGpsCoords] = useState({
    lat: (selectedStore || availableStores[0])?.latitude || -6.8912,
    lng: (selectedStore || availableStores[0])?.longitude || 107.5982,
  });
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('idle'); // 'detecting' | 'live' | 'fallback'
  const [isSuccess, setIsSuccess] = useState(false);

  const detectDeviceGPS = useCallback((fallbackLat, fallbackLng) => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      setGpsStatus('detecting');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsCoords({
            lat: parseFloat(pos.coords.latitude.toFixed(6)),
            lng: parseFloat(pos.coords.longitude.toFixed(6)),
          });
          setGpsAccuracy(Math.round(pos.coords.accuracy || 12));
          setGpsStatus('live');
        },
        (err) => {
          console.warn('Geolocation unavailable, fallback to store target:', err);
          if (fallbackLat && fallbackLng) {
            setGpsCoords({ lat: fallbackLat, lng: fallbackLng });
          }
          setGpsAccuracy(null);
          setGpsStatus('fallback');
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 10000 }
      );
    } else {
      setGpsStatus('fallback');
    }
  }, []);

  useEffect(() => {
    if (selectedStore) {
      setStore(selectedStore);
      detectDeviceGPS(selectedStore.latitude, selectedStore.longitude);
    } else {
      const stores = db.getStores(staff?.id);
      if (stores.length > 0) {
        setStore(stores[0]);
        detectDeviceGPS(stores[0].latitude, stores[0].longitude);
      }
    }
  }, [selectedStore, staff?.id, detectDeviceGPS]);

  const handlePerformCheckin = () => {
    if (!store) return;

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

  if (!store && availableStores.length === 0) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <ArrowLeft size={16} color="#0284c7" />
          <Text style={styles.backBtnText}>Kembali ke Rute</Text>
        </TouchableOpacity>

        <View style={styles.stateContainer}>
          <AlertCircle size={36} color="#64748b" />
          <Text style={styles.stateTitle}>Tidak Ada Toko Ditugaskan</Text>
          <Text style={styles.stateSubtitle}>
            Belum ada outlet dalam rute Anda. Silakan sinkronkan rute atau hubungi admin/supervisor.
          </Text>
          <TouchableOpacity style={styles.stateActionBtn} onPress={onBack}>
            <Text style={styles.stateActionBtnText}>Kembali ke Menu Utama</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <ArrowLeft size={16} color="#0284c7" />
        <Text style={styles.backBtnText}>Kembali ke Rute</Text>
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Check-in Kunjungan (GPS)</Text>
        <Text style={styles.subtitle}>
          Verifikasi kehadiran kunjungan toko menggunakan koordinat GPS perangkat
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Toko Tujuan</Text>
        <Text style={styles.storeName}>{store?.name}</Text>
        <Text style={styles.storeAddress}>{store?.address}</Text>

        {availableStores.length > 1 && (
          <View style={{ marginTop: 12 }}>
            <Text style={styles.selectorLabel}>Pilih Toko Lain di Rute Hari Ini:</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.storeSelectorScroll}
            >
              {availableStores.map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.storePill, store?.id === s.id && styles.storePillActive]}
                  onPress={() => {
                    setStore(s);
                    detectDeviceGPS(s.latitude, s.longitude);
                  }}
                >
                  <Text style={[styles.storePillText, store?.id === s.id && styles.storePillTextActive]}>
                    {s.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={styles.divider} />

        <View style={styles.infoRow}>
          <View style={styles.infoCol}>
            <Text style={styles.infoLabel}>ID Referensi Kunjungan</Text>
            <View style={styles.ulidBox}>
              <Smartphone size={15} color="#0284c7" />
              <Text style={styles.ulidText}>{currentULID}</Text>
            </View>
          </View>
        </View>

        <View style={styles.divider} />

        {/* GPS Coordinates Comparison */}
        <View style={styles.coordsHeaderRow}>
          <Text style={styles.coordsSectionTitle}>Verifikasi Lokasi GPS</Text>
          <TouchableOpacity
            style={styles.refreshGpsBtn}
            onPress={() => detectDeviceGPS(store?.latitude, store?.longitude)}
            disabled={gpsStatus === 'detecting'}
          >
            {gpsStatus === 'detecting' ? (
              <ActivityIndicator size="small" color="#0284c7" />
            ) : (
              <RefreshCw size={12} color="#0284c7" />
            )}
            <Text style={styles.refreshGpsText}>Perbarui GPS</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.coordsGrid}>
          <View style={styles.coordBox}>
            <View style={styles.coordBoxHeader}>
              <MapPin size={13} color="#64748b" />
              <Text style={styles.coordBoxLabel}>Target Toko</Text>
            </View>
            <Text style={styles.coordText}>
              {store?.latitude?.toFixed(4)}, {store?.longitude?.toFixed(4)}
            </Text>
            <Text style={styles.coordSub}>Lokasi terdaftar</Text>
          </View>

          <View style={[styles.coordBox, styles.coordBoxDevice]}>
            <View style={styles.coordBoxHeader}>
              <LocateFixed size={13} color="#059669" />
              <Text style={[styles.coordBoxLabel, { color: '#059669' }]}>Posisi Sales</Text>
            </View>
            <Text style={[styles.coordText, { color: '#059669' }]}>
              {gpsCoords.lat?.toFixed(4)}, {gpsCoords.lng?.toFixed(4)}
            </Text>
            <Text style={[styles.coordSub, { color: '#047857' }]}>
              {gpsStatus === 'live'
                ? `GPS Aktif (±${gpsAccuracy}m)`
                : gpsStatus === 'detecting'
                ? 'Mendeteksi satelit...'
                : 'Estimasi koordinat'}
            </Text>
          </View>
        </View>
      </View>

      {isSuccess ? (
        <View style={styles.successBanner}>
          <CheckCircle2 size={24} color="#059669" />
          <View style={{ flex: 1 }}>
            <Text style={styles.successTitle}>Check-in Berhasil Dicatat!</Text>
            <Text style={styles.successDesc}>
              Tersimpan di perangkat ({currentULID}). Siap disinkronkan otomatis ke server.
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
    backgroundColor: '#f8fafc',
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 36,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
    backgroundColor: '#ffffff',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  backBtnText: {
    color: '#0284c7',
    fontSize: 13,
    fontWeight: '600',
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 3,
    lineHeight: 18,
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
    lineHeight: 18,
  },
  selectorLabel: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
    marginBottom: 6,
  },
  storeSelectorScroll: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  storePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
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
  coordsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  coordsSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  refreshGpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  refreshGpsText: {
    fontSize: 11,
    color: '#0284c7',
    fontWeight: '600',
  },
  coordsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  coordBox: {
    flex: 1,
    backgroundColor: '#f8fafc',
    padding: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  coordBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  coordBoxLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  coordBoxDevice: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  coordText: {
    fontSize: 12,
    color: '#0f172a',
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  coordSub: {
    fontSize: 10.5,
    color: '#64748b',
    marginTop: 2,
    fontWeight: '500',
  },
  checkinBtn: {
    backgroundColor: '#0284c7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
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
  stateContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 16,
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 12,
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
    maxWidth: 280,
  },
  stateActionBtn: {
    marginTop: 18,
    backgroundColor: '#0284c7',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  stateActionBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
});
