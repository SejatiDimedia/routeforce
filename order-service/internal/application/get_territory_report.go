package application

import (
	"context"
	"time"

	"routeforce/order-service/internal/domain"
)

type GetTerritoryReportUseCase struct {
	reportRepo domain.ReportRepository
	generateUC *GenerateTerritoryReportUseCase
}

func NewGetTerritoryReportUseCase(
	reportRepo domain.ReportRepository,
	generateUC *GenerateTerritoryReportUseCase,
) *GetTerritoryReportUseCase {
	return &GetTerritoryReportUseCase{
		reportRepo: reportRepo,
		generateUC: generateUC,
	}
}

type GetTerritoryReportInput struct {
	TerritoryID *string
	Period      string
}

func (uc *GetTerritoryReportUseCase) Execute(ctx context.Context, input GetTerritoryReportInput) ([]*domain.SalesReportByTerritoryDoc, error) {
	period := input.Period
	if period == "" {
		period = time.Now().UTC().Format("2006-01")
	}

	// 1. Try reading from MongoDB denormalized read model
	if uc.reportRepo != nil {
		if input.TerritoryID != nil && *input.TerritoryID != "" {
			doc, err := uc.reportRepo.FindByTerritoryAndPeriod(ctx, *input.TerritoryID, period)
			if err == nil && doc != nil {
				return []*domain.SalesReportByTerritoryDoc{doc}, nil
			}
		} else {
			docs, err := uc.reportRepo.FindAllByPeriod(ctx, period)
			if err == nil && len(docs) > 0 {
				return docs, nil
			}
		}
	}

	// 2. If not found in MongoDB, trigger on-demand generation from PostgreSQL
	if uc.generateUC != nil {
		generated, err := uc.generateUC.Execute(ctx, period)
		if err != nil {
			return nil, err
		}

		if input.TerritoryID != nil && *input.TerritoryID != "" {
			var filtered []*domain.SalesReportByTerritoryDoc
			for _, g := range generated {
				if g.TerritoryID == *input.TerritoryID {
					filtered = append(filtered, g)
				}
			}
			return filtered, nil
		}
		return generated, nil
	}

	return []*domain.SalesReportByTerritoryDoc{}, nil
}
