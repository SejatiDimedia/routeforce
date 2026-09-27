import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { TrendingUp, User, Lock, ArrowRight, ShieldCheck, Wifi, Sparkles, CheckCircle2 } from 'lucide-react';

export default function LoginScreen({ onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleLogin = async (loginEmail, loginPassword) => {
    const activeEmail = loginEmail || email;
    const activePassword = loginPassword || password;

    if (!activeEmail.trim() || !activePassword.trim()) {
      setErrorMessage('Harap masukkan email dan kata sandi sales.');
      return;
    }

    setLoading(true);
    setErrorMessage('');

    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: activeEmail.trim(),
          password: activePassword,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Email atau kata sandi tidak valid.');
      }

      const token = data.Token || data.token;
      const staff = {
        id: data.StaffID || data.staff_id || 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
        name: data.Name || data.name || (activeEmail.includes('west') ? 'Agus Sales Barat' : 'Budi Sales'),
        email: data.Email || data.email || activeEmail,
        role: data.Role || data.role || 'sales_rep',
        territory_id: data.TerritoryID || data.territory_id || 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        territory_name: activeEmail.includes('west') ? 'Wilayah Bandung Barat' : 'Wilayah Bandung Timur',
      };

      if (!token) {
        throw new Error('Server tidak mengembalikan token autentikasi.');
      }

      onLoginSuccess(token, staff);
    } catch (err) {
      setErrorMessage(err.message || 'Gagal terhubung ke server autentikasi.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = (demoEmail, demoPassword) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    handleLogin(demoEmail, demoPassword);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Brand Header */}
      <View style={styles.header}>
        <View style={styles.logoBadge}>
          <TrendingUp size={28} color="#ffffff" strokeWidth={2.5} />
        </View>
        <Text style={styles.brandTitle}>RouteForce SFA</Text>
        <Text style={styles.brandSubtitle}>
          Portal Petugas Lapangan & Taking Order
        </Text>
        <View style={styles.offlinePill}>
          <Wifi size={13} color="#059669" />
          <Text style={styles.offlinePillText}>Offline-First Enabled</Text>
        </View>
      </View>

      {/* Main Login Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Masuk ke Akun Sales</Text>
        <Text style={styles.cardDesc}>
          Gunakan kredensial resmi distributor untuk mengakses rute harian.
        </Text>

        {errorMessage ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {/* Email Field */}
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Email / NIK Sales Rep</Text>
          <View style={styles.inputWrapper}>
            <User size={16} color="#64748b" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="sales@routeforce.local"
              placeholderTextColor="#94a3b8"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (errorMessage) setErrorMessage('');
              }}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>
        </View>

        {/* Password Field */}
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Kata Sandi</Text>
          <View style={styles.inputWrapper}>
            <Lock size={16} color="#64748b" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="••••••••••••"
              placeholderTextColor="#94a3b8"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (errorMessage) setErrorMessage('');
              }}
              secureTextEntry
            />
          </View>
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={[styles.loginBtn, loading && styles.loginBtnDisabled]}
          onPress={() => handleLogin()}
          disabled={loading}
        >
          {loading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color="#ffffff" />
              <Text style={styles.loginBtnText}>Memverifikasi Kredensial...</Text>
            </View>
          ) : (
            <View style={styles.loadingRow}>
              <Text style={styles.loginBtnText}>Masuk & Buka Rute</Text>
              <ArrowRight size={16} color="#ffffff" />
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Quick Demo Accounts */}
      <View style={styles.demoSection}>
        <View style={styles.demoHeader}>
          <Sparkles size={15} color="#0284c7" />
          <Text style={styles.demoTitle}>Pilih Akun Demo Sales (1-Tap):</Text>
        </View>

        <TouchableOpacity
          style={styles.demoCard}
          onPress={() => handleQuickLogin('sales@routeforce.local', 'Password123!')}
          disabled={loading}
        >
          <View style={styles.demoAvatar}>
            <Text style={styles.demoAvatarText}>B</Text>
          </View>
          <View style={styles.demoInfo}>
            <Text style={styles.demoName}>Budi Sales</Text>
            <Text style={styles.demoSub}>sales@routeforce.local • Bandung Timur</Text>
          </View>
          <View style={styles.demoBadge}>
            <Text style={styles.demoBadgeText}>Pilih</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.demoCard}
          onPress={() => handleQuickLogin('sales.west@routeforce.local', 'Password123!')}
          disabled={loading}
        >
          <View style={[styles.demoAvatar, { backgroundColor: '#7c3aed' }]}>
            <Text style={styles.demoAvatarText}>A</Text>
          </View>
          <View style={styles.demoInfo}>
            <Text style={styles.demoName}>Agus Sales Barat</Text>
            <Text style={styles.demoSub}>sales.west@routeforce.local • Bandung Barat</Text>
          </View>
          <View style={styles.demoBadge}>
            <Text style={styles.demoBadgeText}>Pilih</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Offline Notice Banner */}
      <View style={styles.footerNote}>
        <ShieldCheck size={16} color="#0284c7" />
        <Text style={styles.footerNoteText}>
          Sesi login disimpan otomatis di penyimpanan lokal perangkat. Anda tetap dapat membuka jadwal kunjungan dan menginput pesanan saat sinyal internet terputus di lapangan.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f1f5f9',
  },
  contentContainer: {
    padding: 20,
    paddingTop: 36,
    paddingBottom: 40,
    alignItems: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoBadge: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    marginBottom: 12,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.5,
  },
  brandSubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 3,
    textAlign: 'center',
  },
  offlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 9999,
    marginTop: 10,
  },
  offlinePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 22,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    marginBottom: 20,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
  },
  cardDesc: {
    fontSize: 12.5,
    color: '#64748b',
    marginTop: 3,
    marginBottom: 16,
    lineHeight: 18,
  },
  errorBox: {
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 12,
    fontWeight: '600',
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    paddingHorizontal: 10,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    height: 42,
    fontSize: 13.5,
    color: '#0f172a',
    outlineStyle: 'none',
  },
  loginBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 8,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  loginBtnDisabled: {
    backgroundColor: '#94a3b8',
    shadowOpacity: 0,
  },
  loginBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '700',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  demoSection: {
    width: '100%',
    maxWidth: 420,
    marginBottom: 20,
  },
  demoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  demoTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  demoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
  },
  demoAvatar: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  demoAvatarText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
  demoInfo: {
    flex: 1,
  },
  demoName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  demoSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  demoBadge: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  demoBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
  },
  footerNote: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    padding: 12,
    gap: 10,
    alignItems: 'flex-start',
  },
  footerNoteText: {
    flex: 1,
    fontSize: 11,
    color: '#166534',
    lineHeight: 16,
  },
});
