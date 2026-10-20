import React from 'react';

/**
 * RouteForce Official Brand Mark & Logo Component
 *
 * Official Asset: Route Highway 'R' App Icon (PNG from generated brand identity)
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

  const markImg = (
    <img
      src="/routeforce-logo.png"
      alt="RouteForce Logo"
      width={size}
      height={size}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
        borderRadius: `${Math.round(size * 0.225)}px`,
      }}
    />
  );

  if (variant === 'mark') {
    return <div style={{ display: 'inline-flex', alignItems: 'center', ...style }}>{markImg}</div>;
  }

  if (variant === 'vertical') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', ...style }}>
        {markImg}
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
      {markImg}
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
