import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateKPISummary,
  formatCurrency,
  formatNumber,
  formatNominal,
  parseFormattedNumber,
  formatPercentage,
  filterHighValueOrders,
  aggregateTopProducts,
  calculateGeofenceCompliance,
} from '../src/services/dashboardLogic.js';

test('formatNumber correctly formats nominal numbers with dots', () => {
  assert.equal(formatNumber(1000), '1.000');
  assert.equal(formatNumber(25000000), '25.000.000');
  assert.equal(formatNumber(0), '0');
  assert.equal(formatNumber(null), '0');
  assert.equal(formatNumber('5000'), '5.000');
  assert.equal(formatNumber(54.1, 1), '54,1');
});

test('formatNominal formats with or without currency prefix', () => {
  assert.equal(formatNominal(1000), '1.000');
  assert.equal(formatNominal(1000, true), 'Rp 1.000');
  assert.equal(formatNominal(250000), '250.000');
});

test('parseFormattedNumber correctly converts formatted strings to numbers', () => {
  assert.equal(parseFormattedNumber('1.000'), 1000);
  assert.equal(parseFormattedNumber('Rp 25.000.000'), 25000000);
  assert.equal(parseFormattedNumber('50.000'), 50000);
  assert.equal(parseFormattedNumber(1250), 1250);
});

test('formatCurrency correctly formats IDR numbers', () => {
  assert.equal(formatCurrency(0), 'Rp 0');
  assert.equal(formatCurrency(1000), 'Rp 1.000');
  assert.equal(formatCurrency(1672000), 'Rp 1.672.000');
  assert.equal(formatCurrency(38000), 'Rp 38.000');
});

test('formatPercentage formats floating point and whole percentages neatly', () => {
  assert.equal(formatPercentage(0.9900990099009901), '0.99%');
  assert.equal(formatPercentage(22.330097087378643), '22.3%');
  assert.equal(formatPercentage(60), '60%');
  assert.equal(formatPercentage(0), '0%');
  assert.equal(formatPercentage(null), '0%');
});

test('calculateKPISummary computes total revenue, orders, and coverage across territories', () => {
  const mockReports = [
    {
      territory_id: 'terr-1',
      territory_name: 'Wilayah Bandung Barat',
      total_revenue: 500000,
      total_orders: 5,
      store_coverage: {
        total_stores: 10,
        visited_stores: 4,
        coverage_percentage: 40,
      },
    },
    {
      territory_id: 'terr-2',
      territory_name: 'Wilayah Bandung Timur',
      total_revenue: 1500000,
      total_orders: 15,
      store_coverage: {
        total_stores: 10,
        visited_stores: 8,
        coverage_percentage: 80,
      },
    },
  ];

  const mockOrders = [
    { id: 'ord-1', status: 'pending', total_amount: 150000 },
    { id: 'ord-2', status: 'confirmed', total_amount: 50000 },
    { id: 'ord-3', status: 'pending', total_amount: 75000 },
  ];

  const summary = calculateKPISummary(mockReports, mockOrders);

  assert.equal(summary.totalRevenue, 2000000);
  assert.equal(summary.totalOrders, 20);
  assert.equal(summary.totalStores, 20);
  assert.equal(summary.visitedStores, 12);
  assert.equal(summary.coveragePercentage, 60);
  assert.equal(summary.pendingOrdersCount, 2);
  assert.equal(summary.highValuePendingCount, 1);
});

test('filterHighValueOrders filters orders exceeding given threshold', () => {
  const orders = [
    { id: 'ord-1', total_amount: 50000 },
    { id: 'ord-2', total_amount: 100000 },
    { id: 'ord-3', total_amount: 380000 },
    { id: 'ord-4', total_amount: 12000 },
  ];

  const highValue = filterHighValueOrders(orders, 100000);
  assert.equal(highValue.length, 2);
  assert.equal(highValue[0].id, 'ord-2');
  assert.equal(highValue[1].id, 'ord-3');
});

test('aggregateTopProducts aggregates products from multiple territory reports and sorts by revenue', () => {
  const mockReports = [
    {
      territory_name: 'Wilayah Bandung Timur',
      top_products: [
        { product_id: 'p-1', product_name: 'Minyak Goreng Sania 2L', total_qty: 20, revenue: 760000 },
        { product_id: 'p-2', product_name: 'Beras Ramos 5kg', total_qty: 5, revenue: 375000 },
      ],
    },
    {
      territory_name: 'Wilayah Bandung Barat',
      top_products: [
        { product_id: 'p-1', product_name: 'Minyak Goreng Sania 2L', total_qty: 10, revenue: 380000 },
      ],
    },
  ];

  const top = aggregateTopProducts(mockReports);
  assert.equal(top.length, 2);
  assert.equal(top[0].product_id, 'p-1');
  assert.equal(top[0].total_qty, 30);
  assert.equal(top[0].revenue, 1140000);
  assert.equal(top[1].product_id, 'p-2');
  assert.equal(top[1].revenue, 375000);
});

test('calculateGeofenceCompliance audits store check-in violations and accuracy', () => {
  const stores = [
    { store_id: 's-1', status: 'completed', distance_meters: 15.2, is_geofence_valid: true },
    { store_id: 's-2', status: 'completed', distance_meters: 85.0, is_geofence_valid: true },
    { store_id: 's-3', status: 'completed', distance_meters: 350.0, is_geofence_valid: false }, // violation
    { store_id: 's-4', status: 'pending', distance_meters: 0, is_geofence_valid: true }, // not visited yet
  ];

  const result = calculateGeofenceCompliance(stores, 100);

  assert.equal(result.totalVisited, 3);
  assert.equal(result.violations, 1);
  assert.equal(result.validCount, 2);
  assert.equal(result.complianceRate, 67); // 2/3 = 66.6% => 67%
});
