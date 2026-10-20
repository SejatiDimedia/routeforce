package postgres

import (
	"context"
	"database/sql"
	"fmt"
	"math"

	"routeforce/order-service/internal/domain"
)

type ReportAggregatorRepository struct {
	db *sql.DB
}

func NewReportAggregatorRepository(db *sql.DB) *ReportAggregatorRepository {
	return &ReportAggregatorRepository{db: db}
}

func (r *ReportAggregatorRepository) ListTerritoryIDs(ctx context.Context) ([]string, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT id FROM territory ORDER BY name;`)
	if err != nil {
		return nil, fmt.Errorf("failed to query territories: %w", err)
	}
	defer rows.Close()

	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, nil
}

func (r *ReportAggregatorRepository) AggregateTerritoryReport(ctx context.Context, territoryID, period string) (*domain.SalesReportByTerritoryDoc, error) {
	// 1. Get territory name
	var territoryName string
	err := r.db.QueryRowContext(ctx, `SELECT name FROM territory WHERE id = $1;`, territoryID).Scan(&territoryName)
	if err != nil {
		return nil, fmt.Errorf("territory %s not found: %w", territoryID, err)
	}

	// 2. Aggregate Total Revenue and Total Orders
	queryTotals := `
		SELECT 
			COALESCE(SUM(o.total_amount), 0), 
			COUNT(o.id)
		FROM "order" o
		JOIN store s ON o.store_id = s.id
		WHERE s.territory_id = $1 
		  AND TO_CHAR(o.created_at, 'YYYY-MM') = $2
		  AND o.status != 'cancelled';
	`
	var totalRevenue float64
	var totalOrders int
	if err := r.db.QueryRowContext(ctx, queryTotals, territoryID, period).Scan(&totalRevenue, &totalOrders); err != nil {
		return nil, fmt.Errorf("failed to aggregate totals: %w", err)
	}

	// 3. Aggregate Top Products
	queryTopProducts := `
		SELECT 
			oi.product_id,
			p.name,
			SUM(oi.qty) as total_qty,
			COALESCE(SUM(oi.qty * oi.price_at_order), 0) as revenue
		FROM order_item oi
		JOIN "order" o ON oi.order_id = o.id
		JOIN store s ON o.store_id = s.id
		JOIN product p ON oi.product_id = p.id
		WHERE s.territory_id = $1 
		  AND TO_CHAR(o.created_at, 'YYYY-MM') = $2
		  AND o.status != 'cancelled'
		GROUP BY oi.product_id, p.name
		ORDER BY revenue DESC
		LIMIT 5;
	`
	rows, err := r.db.QueryContext(ctx, queryTopProducts, territoryID, period)
	if err != nil {
		return nil, fmt.Errorf("failed to query top products: %w", err)
	}
	defer rows.Close()

	var topProducts []domain.TopProductStat
	for rows.Next() {
		var p domain.TopProductStat
		if err := rows.Scan(&p.ProductID, &p.ProductName, &p.TotalQty, &p.Revenue); err != nil {
			return nil, err
		}
		topProducts = append(topProducts, p)
	}

	// 4. Store Coverage
	var totalStores int
	if err := r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM store WHERE territory_id = $1;`, territoryID).Scan(&totalStores); err != nil {
		return nil, fmt.Errorf("failed to count total stores: %w", err)
	}

	var visitedStores int
	queryVisited := `
		SELECT COUNT(DISTINCT v.store_id)
		FROM visit v
		JOIN store s ON v.store_id = s.id
		WHERE s.territory_id = $1
		  AND TO_CHAR(v.checkin_at_client, 'YYYY-MM') = $2;
	`
	if err := r.db.QueryRowContext(ctx, queryVisited, territoryID, period).Scan(&visitedStores); err != nil {
		return nil, fmt.Errorf("failed to count visited stores: %w", err)
	}

	var coveragePct float64
	if totalStores > 0 {
		coveragePct = (float64(visitedStores) / float64(totalStores)) * 100.0
		coveragePct = math.Round(coveragePct*100) / 100
	}

	storeCoverage := domain.StoreCoverageStat{
		TotalStores:        totalStores,
		VisitedStores:      visitedStores,
		CoveragePercentage: coveragePct,
	}

	return domain.NewSalesReportByTerritoryDoc(
		territoryID,
		territoryName,
		period,
		totalRevenue,
		totalOrders,
		topProducts,
		storeCoverage,
	)
}
