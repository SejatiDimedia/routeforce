package application_test

import (
	"context"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type mockCatalogRepository struct {
	docs map[string]*domain.ProductCatalogDoc
}

func newMockCatalogRepository() *mockCatalogRepository {
	return &mockCatalogRepository{docs: make(map[string]*domain.ProductCatalogDoc)}
}

func (m *mockCatalogRepository) Save(ctx context.Context, doc *domain.ProductCatalogDoc) error {
	m.docs[doc.ProductID] = doc
	return nil
}

func (m *mockCatalogRepository) FindAll(ctx context.Context) ([]*domain.ProductCatalogDoc, error) {
	var list []*domain.ProductCatalogDoc
	for _, d := range m.docs {
		list = append(list, d)
	}
	return list, nil
}

func (m *mockCatalogRepository) FindByProductID(ctx context.Context, productID string) (*domain.ProductCatalogDoc, error) {
	doc, ok := m.docs[productID]
	if !ok {
		return nil, nil
	}
	return doc, nil
}

type mockReportRepository struct {
	reports map[string]*domain.SalesReportByTerritoryDoc // key: territoryID + ":" + period
}

func newMockReportRepository() *mockReportRepository {
	return &mockReportRepository{reports: make(map[string]*domain.SalesReportByTerritoryDoc)}
}

func (m *mockReportRepository) UpsertReport(ctx context.Context, report *domain.SalesReportByTerritoryDoc) error {
	key := report.TerritoryID + ":" + report.Period
	m.reports[key] = report
	return nil
}

func (m *mockReportRepository) FindByTerritoryAndPeriod(ctx context.Context, territoryID, period string) (*domain.SalesReportByTerritoryDoc, error) {
	key := territoryID + ":" + period
	r, ok := m.reports[key]
	if !ok {
		return nil, nil
	}
	return r, nil
}

func (m *mockReportRepository) FindAllByPeriod(ctx context.Context, period string) ([]*domain.SalesReportByTerritoryDoc, error) {
	var list []*domain.SalesReportByTerritoryDoc
	for _, r := range m.reports {
		if r.Period == period {
			list = append(list, r)
		}
	}
	return list, nil
}

type mockReportAggregatorRepo struct {
	territoryIDs []string
	reportData   map[string]*domain.SalesReportByTerritoryDoc
}

func (m *mockReportAggregatorRepo) ListTerritoryIDs(ctx context.Context) ([]string, error) {
	return m.territoryIDs, nil
}

func (m *mockReportAggregatorRepo) AggregateTerritoryReport(ctx context.Context, territoryID, period string) (*domain.SalesReportByTerritoryDoc, error) {
	key := territoryID + ":" + period
	return m.reportData[key], nil
}

func TestGetCatalogUseCase_FromMongo(t *testing.T) {
	// Arrange
	catalogRepo := newMockCatalogRepository()
	doc, _ := domain.NewProductCatalogDoc(
		"prod-1",
		"Minyak Goreng Sania 2L",
		"Sembako",
		[]domain.PackagingVariant{
			{Unit: "botol", ConversionToBase: 1},
			{Unit: "dus (isi 6)", ConversionToBase: 6},
		},
		[]domain.ActivePromo{
			{Name: "Beli 5 Gratis 1", ValidUntil: time.Now().Add(24 * time.Hour), MinQty: 5},
		},
	)
	catalogRepo.Save(context.Background(), doc)

	uc := application.NewGetCatalogUseCase(catalogRepo, nil)

	// Act
	results, err := uc.Execute(context.Background())

	// Assert
	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}
	if len(results) != 1 {
		t.Fatalf("expected 1 catalog doc, got %d", len(results))
	}
	if results[0].Name != "Minyak Goreng Sania 2L" {
		t.Errorf("expected product name Minyak Goreng Sania 2L, got %s", results[0].Name)
	}
	if len(results[0].PackagingVariants) != 2 {
		t.Errorf("expected 2 packaging variants, got %d", len(results[0].PackagingVariants))
	}
}

func TestGetTerritoryReportUseCase_Success(t *testing.T) {
	// Arrange
	reportRepo := newMockReportRepository()
	aggregatorRepo := &mockReportAggregatorRepo{
		territoryIDs: []string{"terr-1"},
		reportData: map[string]*domain.SalesReportByTerritoryDoc{
			"terr-1:2026-09": {
				TerritoryID:   "terr-1",
				TerritoryName: "Wilayah Bandung Timur",
				Period:        "2026-09",
				TotalRevenue:  154200000,
				TotalOrders:   87,
				TopProducts: []domain.TopProductStat{
					{ProductID: "prod-1", ProductName: "Minyak Goreng", TotalQty: 320, Revenue: 12160000},
				},
				StoreCoverage: domain.StoreCoverageStat{
					TotalStores:        45,
					VisitedStores:      38,
					CoveragePercentage: 84.4,
				},
				GeneratedAt: time.Now().UTC(),
			},
		},
	}

	generateUC := application.NewGenerateTerritoryReportUseCase(aggregatorRepo, reportRepo)
	getUC := application.NewGetTerritoryReportUseCase(reportRepo, generateUC)

	// Act: First fetch triggers generation from aggregator and stores into MongoDB
	terrID := "terr-1"
	reports, err := getUC.Execute(context.Background(), application.GetTerritoryReportInput{
		TerritoryID: &terrID,
		Period:      "2026-09",
	})

	// Assert
	if err != nil {
		t.Fatalf("expected nil error, got %v", err)
	}
	if len(reports) != 1 {
		t.Fatalf("expected 1 report, got %d", len(reports))
	}
	if reports[0].TerritoryName != "Wilayah Bandung Timur" {
		t.Errorf("expected Wilayah Bandung Timur, got %s", reports[0].TerritoryName)
	}
	if reports[0].TotalRevenue != 154200000 {
		t.Errorf("expected 154200000 revenue, got %f", reports[0].TotalRevenue)
	}
	if reports[0].StoreCoverage.CoveragePercentage != 84.4 {
		t.Errorf("expected 84.4%% coverage, got %f", reports[0].StoreCoverage.CoveragePercentage)
	}

	// Act 2: Second fetch reads directly from MongoDB cache
	cachedReports, err := getUC.Execute(context.Background(), application.GetTerritoryReportInput{
		TerritoryID: &terrID,
		Period:      "2026-09",
	})
	if err != nil || len(cachedReports) != 1 {
		t.Fatalf("expected cached report from MongoDB, got %v", cachedReports)
	}
}
