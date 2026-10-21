/**
 * Dashboard business logic & data transformations
 */

export function formatNumber(val, decimals = null) {
  if (val == null || val === '') return '0';
  const num = Number(val);
  if (isNaN(num)) return '0';

  if (decimals !== null && decimals >= 0) {
    const fixed = num.toFixed(decimals);
    const [intPart, decPart] = fixed.split('.');
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return decPart ? `${formattedInt},${decPart}` : formattedInt;
  }

  if (num % 1 !== 0) {
    const parts = num.toString().split('.');
    const formattedInt = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${formattedInt},${parts[1]}`;
  }

  return Math.round(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatNominal(val, withCurrency = false) {
  const formatted = formatNumber(val);
  return withCurrency ? `Rp ${formatted}` : formatted;
}

export function parseFormattedNumber(str) {
  if (str == null) return 0;
  if (typeof str === 'number') return str;
  const cleaned = str.toString().replace(/[^0-9,-]/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

export function formatCurrency(amount) {
  if (amount == null || amount === '' || isNaN(amount)) return 'Rp 0';
  const num = Math.round(Number(amount));
  return 'Rp ' + formatNumber(num);
}

export function formatPercentage(val, maxDecimals = 1) {
  if (val == null || isNaN(val)) return '0%';
  const num = Number(val);
  if (num === 0) return '0%';
  if (num % 1 === 0) return `${num}%`;
  const decimals = (num > 0 && num < 1) ? 2 : maxDecimals;
  return `${parseFloat(num.toFixed(decimals))}%`;
}

export function calculateKPISummary(reports = [], orders = []) {
  let totalRevenue = 0;
  let totalOrders = 0;
  let totalStores = 0;
  let visitedStores = 0;

  for (const rep of reports) {
    totalRevenue += Number(rep.total_revenue || 0);
    totalOrders += Number(rep.total_orders || 0);
    if (rep.store_coverage) {
      totalStores += Number(rep.store_coverage.total_stores || 0);
      visitedStores += Number(rep.store_coverage.visited_stores || 0);
    }
  }

  const coveragePercentage = totalStores > 0
    ? Math.round((visitedStores / totalStores) * 100)
    : 0;

  const pendingOrders = orders.filter((o) => o.status === 'pending');
  const highValuePending = pendingOrders.filter((o) => Number(o.total_amount || 0) >= 100000);

  return {
    totalRevenue,
    totalOrders,
    totalStores,
    visitedStores,
    coveragePercentage,
    pendingOrdersCount: pendingOrders.length,
    highValuePendingCount: highValuePending.length,
  };
}

export function filterHighValueOrders(orders = [], threshold = 100000) {
  return orders.filter((o) => Number(o.total_amount || 0) >= threshold);
}

export function aggregateTopProducts(reports = []) {
  const productMap = new Map();

  for (const rep of reports) {
    if (!rep.top_products || !Array.isArray(rep.top_products)) continue;
    for (const prod of rep.top_products) {
      const existing = productMap.get(prod.product_id);
      if (existing) {
        existing.total_qty += Number(prod.total_qty || 0);
        existing.revenue += Number(prod.revenue || 0);
      } else {
        productMap.set(prod.product_id, {
          product_id: prod.product_id,
          product_name: prod.product_name,
          total_qty: Number(prod.total_qty || 0),
          revenue: Number(prod.revenue || 0),
        });
      }
    }
  }

  return Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue);
}

export function calculateGeofenceCompliance(stores = [], thresholdMeters = 100) {
  let totalVisited = 0;
  let violations = 0;

  for (const s of stores) {
    if (s.status === 'completed') {
      totalVisited++;
      if (s.distance_meters > thresholdMeters || s.is_geofence_valid === false) {
        violations++;
      }
    }
  }

  const validCount = totalVisited - violations;
  const complianceRate = totalVisited > 0 ? Math.round((validCount / totalVisited) * 100) : 100;

  return {
    totalVisited,
    violations,
    validCount,
    complianceRate,
  };
}

export function formatTerritoryName(rawName) {
  if (!rawName) return '';
  let name = String(rawName).trim();
  // Strip "Wilayah " prefix if present
  name = name.replace(/^wilayah\s+/i, '');
  // Map Indonesian directional terms to clean English
  name = name.replace(/\bTimur\b/gi, 'East');
  name = name.replace(/\bBarat\b/gi, 'West');
  name = name.replace(/\bSelatan\b/gi, 'South');
  name = name.replace(/\bUtara\b/gi, 'North');
  name = name.replace(/\bPusat\b/gi, 'Central');
  return name;
}

