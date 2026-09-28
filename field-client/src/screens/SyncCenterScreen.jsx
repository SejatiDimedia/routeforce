import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { RefreshCw, Wifi, WifiOff, AlertTriangle, CheckCircle, Database, ShieldAlert } from 'lucide-react';
import { db } from '../lib/database.js';
import { syncManager } from '../lib/syncManager.js';

export default function SyncCenterScreen() {
  const [isOnline, setIsOnline] = useState(syncManager.isOnline);
  const [isSyncing, setIsSyncing] = useState(syncManager.isSyncing);
  const [queue, setQueue] = useState([]);
  const [conflicts, setConflicts] = useState([]);
  const [syncResult, setSyncResult] = useState(null);

  const loadData = () => {
    setQueue(db.getPendingQueue());
    setConflicts(db.getConflicts());
    setIsOnline(syncManager.isOnline);
    setIsSyncing(syncManager.isSyncing);
  };

  useEffect(() => {
    loadData();
    const unsubscribe = syncManager.subscribe((state) => {
      setIsOnline(state.isOnline);
      setIsSyncing(state.isSyncing);
      loadData();
    });
    return unsubscribe;
  }, []);

  const handleToggleConnection = () => {
    const next = !isOnline;
    syncManager.setOnlineStatus(next);
    setIsOnline(next);
  };

  const handleSyncNow = async () => {
    setSyncResult(null);
    const res = await syncManager.triggerSync();
    setSyncResult(res);
    loadData();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <View style={styles.header}>
        <Text style={styles.title}>Pusat Sinkronisasi Data</Text>
        <Text style={styles.subtitle}>Sinkronisasi transaksi offline dan penanganan status stok gudang</Text>
      </View>

      {/* Network Mode Card */}
      <View style={styles.card}>
        <View style={styles.modeRow}>
          <View style={styles.modeInfo}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {isOnline ? <Wifi size={20} color="#059669" /> : <WifiOff size={20} color="#d97706" />}
              <Text style={styles.modeTitle}>
                {isOnline ? 'Online (Terhubung ke Server)' : 'Mode Lapangan (Offline)'}
              </Text>
            </View>
            <Text style={styles.modeDesc}>
              {isOnline
                ? 'Transaksi otomatis disinkronkan ke server pusat & memotong stok gudang secara real-time'
                : 'Transaksi tersimpan aman di memori lokal perangkat ini dan akan dikirim saat online'}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.toggleBtn, isOnline ? styles.toggleBtnOffline : styles.toggleBtnOnline]}
            onPress={handleToggleConnection}
          >
            <Text style={[styles.toggleBtnText, isOnline ? styles.toggleTextOffline : styles.toggleTextOnline]}>
              {isOnline ? 'Simulasi Mode Offline' : 'Beralih ke Mode Online'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Sync Action & Stats */}
      <View style={styles.statsCard}>
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: '#0284c7' }]}>{queue.length}</Text>
          <Text style={styles.statLabel}>Antrean Tertunda</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: '#dc2626' }]}>{conflicts.length}</Text>
          <Text style={styles.statLabel}>Kendala Stok</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: '#059669' }]}>
            {db.getOrders().filter((o) => o.status === 'synced').length}
          </Text>
          <Text style={styles.statLabel}>Pesanan Sinkron</Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.syncBtn, (!isOnline || isSyncing || queue.length === 0) && styles.syncBtnDisabled]}
        disabled={!isOnline || isSyncing || queue.length === 0}
        onPress={handleSyncNow}
      >
        <RefreshCw size={17} color="#ffffff" />
        <Text style={styles.syncBtnText}>
          {isSyncing ? 'Sedang Menyinkronkan...' : queue.length === 0 ? 'Semua Data Telah Sinkron' : `Kirim Antrean Sinkronisasi (${queue.length})`}
        </Text>
      </TouchableOpacity>

      {/* Sync Result Banner */}
      {syncResult && (
        <View style={[styles.resultBanner, syncResult.success ? styles.resultSuccess : styles.resultError]}>
          {syncResult.success ? (
            <CheckCircle size={18} color="#059669" />
          ) : (
            <AlertTriangle size={18} color="#dc2626" />
          )}
          <View style={{ flex: 1 }}>
            <Text style={[styles.resultTitle, syncResult.success ? { color: '#059669' } : { color: '#dc2626' }]}>
              {syncResult.status === 207
                ? 'Sinkronisasi Parsial'
                : syncResult.success
                ? 'Sinkronisasi Berhasil'
                : 'Sinkronisasi Gagal'}
            </Text>
            <Text style={styles.resultDesc}>
              {syncResult.success
                ? `Kunjungan: ${syncResult.syncedVisits || 0} | Pesanan: ${syncResult.syncedOrders || 0} | Kendala: ${syncResult.conflicts || 0}`
                : syncResult.error || syncResult.reason}
            </Text>
          </View>
        </View>
      )}

      {/* Conflicts List */}
      {conflicts.length > 0 && (
        <View style={styles.conflictSection}>
          <View style={styles.sectionHeader}>
            <ShieldAlert size={18} color="#dc2626" />
            <Text style={styles.sectionTitle}>Daftar Kendala Transaksi</Text>
          </View>
          <Text style={styles.conflictIntro}>
            Transaksi berikut memerlukan peninjauan supervisor (misal: stok gudang tidak mencukupi saat proses sinkron):
          </Text>

          {conflicts.map((c) => (
            <View key={c.id} style={styles.conflictCard}>
              <View style={styles.conflictHeader}>
                <Text style={styles.conflictType}>Tipe: {c.entity_type.toUpperCase()}</Text>
                <View style={styles.conflictBadge}>
                  <Text style={styles.conflictBadgeText}>Perlu Review</Text>
                </View>
              </View>
              <Text style={styles.conflictUlid}>ID Transaksi: {c.entity_id}</Text>
              <Text style={styles.conflictReason}>Penyebab: {c.reason}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Local Queue Inspector */}
      <View style={styles.queueSection}>
        <View style={styles.sectionHeader}>
          <Database size={18} color="#0284c7" />
          <Text style={styles.sectionTitle}>Antrean Data Offline Lokal</Text>
        </View>

        {queue.length === 0 ? (
          <View style={styles.emptyCard}>
            <CheckCircle size={26} color="#059669" />
            <Text style={styles.emptyText}>Tidak ada antrean tertunda. Seluruh data transaksi telah sinkron.</Text>
          </View>
        ) : (
          <View style={styles.queueList}>
            {queue.map((item) => (
              <View key={item.id} style={styles.queueCard}>
                <View style={styles.queueHeader}>
                  <Text style={styles.queueType}>{item.entity_type.toUpperCase()}</Text>
                  <Text style={styles.queueStatus}>{item.status}</Text>
                </View>
                <Text style={styles.queueUlid}>{item.entity_id}</Text>
                <Text style={styles.queueTime}>
                  Dibuat: {new Date(item.created_at).toLocaleTimeString('id-ID')}
                </Text>
              </View>
            ))}
          </View>
        )}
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
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  modeRow: {
    gap: 12,
  },
  modeInfo: {
    gap: 4,
  },
  modeTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  modeDesc: {
    fontSize: 12,
    color: '#64748b',
  },
  toggleBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    marginTop: 6,
    borderWidth: 1,
  },
  toggleBtnOffline: {
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
  },
  toggleBtnOnline: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  toggleBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  toggleTextOffline: {
    color: '#475569',
  },
  toggleTextOnline: {
    color: '#059669',
  },
  statsCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  statBox: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
    fontWeight: '500',
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#f1f5f9',
  },
  syncBtn: {
    backgroundColor: '#0284c7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
    marginBottom: 16,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  syncBtnDisabled: {
    backgroundColor: '#e2e8f0',
    shadowOpacity: 0,
  },
  syncBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  resultBanner: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 10,
    marginBottom: 16,
    borderWidth: 1,
  },
  resultSuccess: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  resultError: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  resultTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  resultDesc: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  conflictSection: {
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  conflictIntro: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 10,
  },
  conflictCard: {
    backgroundColor: '#fffdf7',
    borderWidth: 1,
    borderColor: '#fed7aa',
    padding: 14,
    borderRadius: 10,
    gap: 4,
    marginBottom: 8,
  },
  conflictHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  conflictType: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9a3412',
  },
  conflictBadge: {
    backgroundColor: '#ffedd5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  conflictBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#c2410c',
  },
  conflictUlid: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: '#475569',
  },
  conflictReason: {
    fontSize: 12,
    color: '#b45309',
    fontWeight: '600',
  },
  queueSection: {
    marginBottom: 30,
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '500',
  },
  queueList: {
    gap: 8,
    marginTop: 8,
  },
  queueCard: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 3,
  },
  queueHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  queueType: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284c7',
  },
  queueStatus: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: '#d97706',
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  queueUlid: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: '#334155',
  },
  queueTime: {
    fontSize: 10,
    color: '#94a3b8',
  },
});
