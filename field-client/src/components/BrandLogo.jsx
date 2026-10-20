import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';

/**
 * RouteForce Field Brand Mark & Logo Component
 *
 * Official Asset: Route Highway 'R' App Icon (PNG from generated brand identity)
 */
export default function BrandLogo({
  size = 48,
  variant = 'vertical',
  subtitle = 'Field Operations & Order Taking',
}) {
  const markImg = (
    <Image
      source={{ uri: '/routeforce-logo.png' }}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.225),
      }}
      resizeMode="contain"
    />
  );

  if (variant === 'mark') {
    return <View>{markImg}</View>;
  }

  return (
    <View style={styles.verticalContainer}>
      {markImg}
      <Text style={styles.brandTitle}>
        Route<Text style={styles.brandAccent}>Force</Text>
      </Text>
      {subtitle ? <Text style={styles.brandSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  verticalContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.5,
    marginTop: 10,
  },
  brandAccent: {
    color: '#0284c7',
  },
  brandSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 3,
    textAlign: 'center',
  },
});
