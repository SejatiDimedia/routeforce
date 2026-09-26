package domain

import (
	"errors"
	"strings"
	"time"
)

var (
	ErrEmptyTerritoryIDInReport   = errors.New("territory_id in report cannot be empty")
	ErrEmptyTerritoryNameInReport = errors.New("territory_name in report cannot be empty")
	ErrEmptyPeriodInReport        = errors.New("period in report cannot be empty")
)

type TopProductStat struct {
	ProductID   string  `json:"product_id" bson:"product_id"`
	ProductName string  `json:"product_name" bson:"product_name"`
	TotalQty    int     `json:"total_qty" bson:"total_qty"`
	Revenue     float64 `json:"revenue" bson:"revenue"`
}

type StoreCoverageStat struct {
	TotalStores        int     `json:"total_stores" bson:"total_stores"`
	VisitedStores      int     `json:"visited_stores" bson:"visited_stores"`
	CoveragePercentage float64 `json:"coverage_percentage" bson:"coverage_percentage"`
}

type SalesReportByTerritoryDoc struct {
	ID            string            `json:"id,omitempty" bson:"_id,omitempty"`
	TerritoryID   string            `json:"territory_id" bson:"territory_id"`
	TerritoryName string            `json:"territory_name" bson:"territory_name"`
	Period        string            `json:"period" bson:"period"` // "YYYY-MM"
	TotalRevenue  float64           `json:"total_revenue" bson:"total_revenue"`
	TotalOrders   int               `json:"total_orders" bson:"total_orders"`
	TopProducts   []TopProductStat  `json:"top_products" bson:"top_products"`
	StoreCoverage StoreCoverageStat `json:"store_coverage" bson:"store_coverage"`
	GeneratedAt   time.Time         `json:"generated_at" bson:"generated_at"`
}

func NewSalesReportByTerritoryDoc(
	territoryID string,
	territoryName string,
	period string,
	totalRevenue float64,
	totalOrders int,
	topProducts []TopProductStat,
	storeCoverage StoreCoverageStat,
) (*SalesReportByTerritoryDoc, error) {
	if strings.TrimSpace(territoryID) == "" {
		return nil, ErrEmptyTerritoryIDInReport
	}
	if strings.TrimSpace(territoryName) == "" {
		return nil, ErrEmptyTerritoryNameInReport
	}
	if strings.TrimSpace(period) == "" {
		return nil, ErrEmptyPeriodInReport
	}

	if topProducts == nil {
		topProducts = []TopProductStat{}
	}

	return &SalesReportByTerritoryDoc{
		TerritoryID:   strings.TrimSpace(territoryID),
		TerritoryName: strings.TrimSpace(territoryName),
		Period:        strings.TrimSpace(period),
		TotalRevenue:  totalRevenue,
		TotalOrders:   totalOrders,
		TopProducts:   topProducts,
		StoreCoverage: storeCoverage,
		GeneratedAt:   time.Now().UTC(),
	}, nil
}
