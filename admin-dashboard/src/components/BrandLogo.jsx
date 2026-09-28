import React from 'react';

/**
 * RouteForce Official Brand Mark & Logo Component
 *
 * Concepts: Waypoint Coordinate Node + Forward Vector Chevron ('RF' monogram)
 *
 * @param {number} size - Size of the logomark in pixels (e.g. 32, 48, 56)
 * @param {'mark' | 'horizontal' | 'vertical'} variant - Display layout
 * @param {'light' | 'dark'} theme - Color scheme for typography
 * @param {string} subtitle - Optional secondary subtitle (e.g. 'Supervisor Portal', 'Field SFA')
 */
export default function BrandLogo({
  size = 36,
  variant = 'mark',
  theme = 'light',
  subtitle = 'Precision Distribution SFA',
  style = {},
}) {
  const isDark = theme === 'dark';
  const textColor = isDark ? '#ffffff' : '#0f172a';
  const subtitleColor = isDark ? '#94a3b8' : '#64748b';

  const markSvg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={`rfGrad-${size}`} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
      </defs>
      {/* Background Badge with subtle rounded corners */}
      <rect width="48" height="48" rx="12" fill={`url(#rfGrad-${size})`} />
      
      {/* Central Waypoint Node with precision beacon halo */}
      <circle cx="24" cy="15" r="5.5" fill="#38bdf8" fillOpacity="0.35" />
      <circle cx="24" cy="15" r="3" fill="#ffffff" />
      
      {/* Interlocking Distribution Vector ('R' & 'F' path geometry) */}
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
      {/* Forward Velocity Vector Crossbar (Chevron Force) */}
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
    return <div style={{ display: 'inline-flex', alignItems: 'center', ...style }}>{markSvg}</div>;
  }

  if (variant === 'vertical') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', ...style }}>
        {markSvg}
        <div style={{ marginTop: '0.85rem' }}>
          <div
            style={{
              fontSize: '1.45rem',
              fontWeight: '800',
              color: textColor,
              letterSpacing: '-0.03em',
              lineHeight: 1.2,
            }}
          >
            Route<span style={{ color: '#0284c7' }}>Force</span>
          </div>
          {subtitle && (
            <div
              style={{
                fontSize: '0.78rem',
                fontWeight: '600',
                color: subtitleColor,
                marginTop: '0.25rem',
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
              }}
            >
              {subtitle}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Horizontal variant
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.75rem', ...style }}>
      {markSvg}
      <div>
        <div
          style={{
            fontSize: size >= 40 ? '1.35rem' : '1.15rem',
            fontWeight: '800',
            color: textColor,
            letterSpacing: '-0.03em',
            lineHeight: 1.2,
          }}
        >
          Route<span style={{ color: '#38bdf8' }}>Force</span>
        </div>
        {subtitle && (
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: '700',
              color: subtitleColor,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
            }}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
