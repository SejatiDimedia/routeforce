import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

/**
 * RouteForce Field Brand Mark & Logo Component
 *
 * Concepts: Waypoint Coordinate Node + Forward Vector Chevron ('RF' monogram)
 */
export default function BrandLogo({
  size = 48,
  variant = 'vertical',
  subtitle = 'Field Operations & Order Taking',
}) {
  const markSvg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: 'block' }}
    >
      <defs>
        <linearGradient id={`rfFieldGrad-${size}`} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill={`url(#rfFieldGrad-${size})`} />
      <circle cx="24" cy="15" r="5.5" fill="#38bdf8" fillOpacity="0.35" />
      <circle cx="24" cy="15" r="3" fill="#ffffff" />
      <path
        d="M15 36V18C15 14.6863 17.6863 12 21 12H27C30.3137 12 33 14.6863 33 18C33 21.3137 30.3137 24 27 24H15"
        stroke="#ffffff"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M22 24L31 36"
        stroke="#ffffff"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M23 24H35M35 24L31 20M35 24L31 28"
        stroke="#38bdf8"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  if (variant === 'mark') {
    return <View>{markSvg}</View>;
  }

  return (
    <View style={styles.verticalContainer}>
      {markSvg}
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
