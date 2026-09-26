package domain_test

import (
	"testing"
	"time"

	"routeforce/order-service/internal/domain"
)

func TestNewProductCatalogDoc_Success(t *testing.T) {
	variants := []domain.PackagingVariant{
		{Unit: "botol", ConversionToBase: 1},
		{Unit: "dus (isi 6)", ConversionToBase: 6},
	}
	promos := []domain.ActivePromo{
		{
			Name:            "Beli 5 Gratis 1",
			ValidUntil:      time.Now().Add(7 * 24 * time.Hour),
			MinQty:          5,
			DiscountPercent: 0,
		},
	}

	doc, err := domain.NewProductCatalogDoc(
		"d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44",
		"Minyak Goreng Sania 2L",
		"Sembako",
		variants,
		promos,
	)
	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}

	if doc.ProductID != "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44" {
		t.Errorf("expected productID d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44, got %s", doc.ProductID)
	}
	if len(doc.PackagingVariants) != 2 {
		t.Errorf("expected 2 packaging variants, got %d", len(doc.PackagingVariants))
	}
	if len(doc.ActivePromos) != 1 {
		t.Errorf("expected 1 active promo, got %d", len(doc.ActivePromos))
	}
	if doc.UpdatedAt.IsZero() {
		t.Errorf("expected non-zero UpdatedAt")
	}
}

func TestNewProductCatalogDoc_Validations(t *testing.T) {
	_, err := domain.NewProductCatalogDoc("", "Product A", "Category", nil, nil)
	if err != domain.ErrEmptyProductIDInCatalog {
		t.Errorf("expected ErrEmptyProductIDInCatalog, got %v", err)
	}

	_, err = domain.NewProductCatalogDoc("prod-1", "", "Category", nil, nil)
	if err != domain.ErrEmptyProductNameInCatalog {
		t.Errorf("expected ErrEmptyProductNameInCatalog, got %v", err)
	}
}

func TestNewSalesReportByTerritoryDoc_Success(t *testing.T) {
	topProducts := []domain.TopProductStat{
		{
			ProductID:   "prod-1",
			ProductName: "Minyak Goreng Sania 2L",
			TotalQty:    100,
			Revenue:     3800000,
		},
	}
	coverage := domain.StoreCoverageStat{
		TotalStores:        10,
		VisitedStores:      8,
		CoveragePercentage: 80.0,
	}

	doc, err := domain.NewSalesReportByTerritoryDoc(
		"terr-1",
		"Wilayah Bandung Timur",
		"2026-09",
		3800000,
		15,
		topProducts,
		coverage,
	)
	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}

	if doc.TerritoryID != "terr-1" {
		t.Errorf("expected territoryID terr-1, got %s", doc.TerritoryID)
	}
	if doc.Period != "2026-09" {
		t.Errorf("expected period 2026-09, got %s", doc.Period)
	}
	if doc.TotalRevenue != 3800000 {
		t.Errorf("expected total revenue 3800000, got %f", doc.TotalRevenue)
	}
	if doc.StoreCoverage.CoveragePercentage != 80.0 {
		t.Errorf("expected coverage 80%%, got %f", doc.StoreCoverage.CoveragePercentage)
	}
	if doc.GeneratedAt.IsZero() {
		t.Errorf("expected non-zero GeneratedAt")
	}
}

func TestNewSalesReportByTerritoryDoc_Validations(t *testing.T) {
	coverage := domain.StoreCoverageStat{}
	_, err := domain.NewSalesReportByTerritoryDoc("", "Territory", "2026-09", 100, 1, nil, coverage)
	if err != domain.ErrEmptyTerritoryIDInReport {
		t.Errorf("expected ErrEmptyTerritoryIDInReport, got %v", err)
	}

	_, err = domain.NewSalesReportByTerritoryDoc("terr-1", "", "2026-09", 100, 1, nil, coverage)
	if err != domain.ErrEmptyTerritoryNameInReport {
		t.Errorf("expected ErrEmptyTerritoryNameInReport, got %v", err)
	}

	_, err = domain.NewSalesReportByTerritoryDoc("terr-1", "Territory", "", 100, 1, nil, coverage)
	if err != domain.ErrEmptyPeriodInReport {
		t.Errorf("expected ErrEmptyPeriodInReport, got %v", err)
	}
}
