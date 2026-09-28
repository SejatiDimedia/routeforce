/**
 * Dashboard business logic & data transformations
 */

export function formatCurrency(amount) {
  if (amount == null || isNaN(amount)) return 'Rp 0';
  const num = Math.round(Number(amount));
  return 'Rp ' + num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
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
