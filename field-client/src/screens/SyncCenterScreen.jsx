import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, RefreshControl } from 'react-native';
import { RefreshCw, Wifi, WifiOff, AlertTriangle, CheckCircle, Database, Smartphone, ShieldAlert } from 'lucide-react';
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
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Sync Center</Text>
        <Text style={styles.subtitle}>Store-and-Forward Offline Engine & Conflict Resolution</Text>
      </View>

      {/* Network Mode Card */}
      <View style={styles.card}>
        <View style={styles.modeRow}>
          <View style={styles.modeInfo}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {isOnline ? <Wifi size={20} color="#10b981" /> : <WifiOff size={20} color="#f59e0b" />}
              <Text style={styles.modeTitle}>
                {isOnline ? 'Online (Terhubung)' : 'Mode Airplane / Offline'}
              </Text>
            </View>
            <Text style={styles.modeDesc}>
              {isOnline
                ? 'Data transaksi dikirim langsung ke server backend'
                : 'Transaksi disimpan di SQLite offline lokal perangkat'}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.toggleBtn, isOnline ? styles.toggleBtnOffline : styles.toggleBtnOnline]}
            onPress={handleToggleConnection}
          >
            <Text style={styles.toggleBtnText}>
              {isOnline ? 'Simulasi Offline' : 'Aktifkan Online'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Sync Action & Stats */}
      <View style={styles.statsCard}>
        <View style={styles.statBox}>
          <Text style={styles.statNumber}>{queue.length}</Text>
          <Text style={styles.statLabel}>Antrean Pending</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: '#f43f5e' }]}>{conflicts.length}</Text>
          <Text style={styles.statLabel}>Konflik Stok</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: '#10b981' }]}>
            {db.getOrders().filter((o) => o.status === 'synced').length}
          </Text>
          <Text style={styles.statLabel}>Order Synced</Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.syncBtn, (!isOnline || isSyncing || queue.length === 0) && styles.syncBtnDisabled]}
        disabled={!isOnline || isSyncing || queue.length === 0}
        onPress={handleSyncNow}
      >
        <RefreshCw size={18} color="#ffffff" style={isSyncing && styles.spin} />
        <Text style={styles.syncBtnText}>
          {isSyncing ? 'Sedang Menyinkronkan...' : queue.length === 0 ? 'Semua Data Terkini' : `Kirim Antrean Sync (${queue.length})`}
        </Text>
      </TouchableOpacity>

      {/* Sync Result Banner */}
      {syncResult && (
        <View style={[styles.resultBanner, syncResult.success ? styles.resultSuccess : styles.resultError]}>
          {syncResult.success ? (
            <CheckCircle size={18} color="#10b981" />
          ) : (
            <AlertTriangle size={18} color="#ef4444" />
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.resultTitle}>
              {syncResult.status === 207
                ? 'Sinkronisasi Parsial (Multi-Status 207)'
                : syncResult.success
                ? 'Sinkronisasi Berhasil (200 OK)'
                : 'Gagal Sinkronisasi'}
            </Text>
            <Text style={styles.resultDesc}>
              {syncResult.success
                ? `Visits: ${syncResult.syncedVisits || 0} | Orders: ${syncResult.syncedOrders || 0} | Konflik: ${syncResult.conflicts || 0}`
                : syncResult.error || syncResult.reason}
            </Text>
          </View>
        </View>
      )}

      {/* Conflicts List */}
      {conflicts.length > 0 && (
        <View style={styles.conflictSection}>
          <View style={styles.sectionHeader}>
            <ShieldAlert size={18} color="#f43f5e" />
            <Text style={styles.sectionTitle}>Pusat Resolusi Konflik</Text>
          </View>
          <Text style={styles.conflictIntro}>
            Order berikut ditolak oleh backend (misal: kuota stok habis di gudang). Perlu peninjauan manual:
          </Text>

          {conflicts.map((c) => (
            <View key={c.id} style={styles.conflictCard}>
              <View style={styles.conflictHeader}>
                <Text style={styles.conflictType}>Tipe: {c.entity_type.toUpperCase()}</Text>
                <View style={styles.conflictBadge}>
                  <Text style={styles.conflictBadgeText}>Manual Review</Text>
                </View>
              </View>
              <Text style={styles.conflictUlid}>Entity ULID: {c.entity_id}</Text>
              <Text style={styles.conflictReason}>Alasan: {c.reason}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Local Queue Inspector */}
      <View style={styles.queueSection}>
        <View style={styles.sectionHeader}>
          <Database size={18} color="#38bdf8" />
          <Text style={styles.sectionTitle}>Antrean SQLite Lokal</Text>
        </View>

        {queue.length === 0 ? (
          <View style={styles.emptyCard}>
            <CheckCircle size={28} color="#10b981" />
            <Text style={styles.emptyText}>Tidak ada antrean pending</Text>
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
    padding: 16,
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#f8fafc',
  },
  subtitle: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 2,
  },
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 14,
  },
  modeRow: {
    gap: 12,
  },
  modeInfo: {
    gap: 4,
  },
  modeTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#f8fafc',
  },
  modeDesc: {
    fontSize: 12,
    color: '#94a3b8',
  },
  toggleBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
    marginTop: 4,
  },
  toggleBtnOffline: {
    backgroundColor: '#334155',
  },
  toggleBtnOnline: {
    backgroundColor: '#059669',
  },
  toggleBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  statsCard: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    marginBottom: 14,
  },
  statBox: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: '#38bdf8',
  },
  statLabel: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#1e293b',
  },
  syncBtn: {
    backgroundColor: '#2563eb',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
    marginBottom: 16,
  },
  syncBtnDisabled: {
    backgroundColor: '#334155',
    opacity: 0.5,
  },
  syncBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  resultBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    marginBottom: 16,
  },
  resultSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: '#10b981',
  },
  resultError: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  resultTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#f8fafc',
  },
  resultDesc: {
    fontSize: 12,
    color: '#cbd5e1',
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#f8fafc',
  },
  conflictSection: {
    marginBottom: 20,
  },
  conflictIntro: {
    fontSize: 12,
    color: '#94a3b8',
    marginBottom: 10,
  },
  conflictCard: {
    backgroundColor: 'rgba(244, 63, 94, 0.08)',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.3)',
    marginBottom: 8,
    gap: 4,
  },
  conflictHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  conflictType: {
    fontSize: 12,
    fontWeight: '700',
    color: '#f43f5e',
  },
  conflictBadge: {
    backgroundColor: '#f43f5e',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  conflictBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
  },
  conflictUlid: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: '#cbd5e1',
  },
  conflictReason: {
    fontSize: 12,
    color: '#fca5a5',
  },
  queueSection: {
    marginBottom: 40,
  },
  emptyCard: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
    gap: 8,
  },
  emptyText: {
    color: '#94a3b8',
    fontSize: 13,
  },
  queueList: {
    gap: 8,
  },
  queueCard: {
    backgroundColor: '#0f172a',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  queueHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  queueType: {
    fontSize: 11,
    fontWeight: '700',
    color: '#38bdf8',
  },
  queueStatus: {
    fontSize: 11,
    color: '#f59e0b',
    fontWeight: '600',
  },
  queueUlid: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: '#f1f5f9',
  },
  queueTime: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 4,
  },
});
