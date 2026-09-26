package application

import (
	"context"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"
)

type GenerateTerritoryReportUseCase struct {
	aggregatorRepo domain.ReportAggregatorRepository
	reportRepo     domain.ReportRepository
}

func NewGenerateTerritoryReportUseCase(
	aggregatorRepo domain.ReportAggregatorRepository,
	reportRepo domain.ReportRepository,
) *GenerateTerritoryReportUseCase {
	return &GenerateTerritoryReportUseCase{
		aggregatorRepo: aggregatorRepo,
		reportRepo:     reportRepo,
	}
}

func (uc *GenerateTerritoryReportUseCase) Execute(ctx context.Context, period string) ([]*domain.SalesReportByTerritoryDoc, error) {
	if period == "" {
		period = time.Now().UTC().Format("2006-01")
	}

	territoryIDs, err := uc.aggregatorRepo.ListTerritoryIDs(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to list territory IDs: %w", err)
	}

	var generatedReports []*domain.SalesReportByTerritoryDoc
	for _, terrID := range territoryIDs {
		doc, err := uc.aggregatorRepo.AggregateTerritoryReport(ctx, terrID, period)
		if err != nil {
			continue
		}
		if doc != nil {
			if uc.reportRepo != nil {
				if err := uc.reportRepo.UpsertReport(ctx, doc); err != nil {
					return nil, fmt.Errorf("failed to save report in MongoDB: %w", err)
				}
			}
			generatedReports = append(generatedReports, doc)
		}
	}

	return generatedReports, nil
}
