package application

import (
	"context"
	"strings"
	"time"

	"routeforce/order-service/internal/domain"
)

type GetCatalogUseCase struct {
	catalogRepo domain.CatalogRepository
	productRepo domain.ProductRepository
}

func NewGetCatalogUseCase(
	catalogRepo domain.CatalogRepository,
	productRepo domain.ProductRepository,
) *GetCatalogUseCase {
	return &GetCatalogUseCase{
		catalogRepo: catalogRepo,
		productRepo: productRepo,
	}
}

func (uc *GetCatalogUseCase) Execute(ctx context.Context) ([]*domain.ProductCatalogDoc, error) {
	if uc.catalogRepo != nil {
		docs, err := uc.catalogRepo.FindAll(ctx)
		if err == nil && len(docs) > 0 {
			return docs, nil
		}
	}

	// Fallback: If MongoDB has no documents, populate from Postgres product catalog
	if uc.productRepo != nil {
		products, err := uc.productRepo.FindAllActive(ctx)
		if err != nil {
			return nil, err
		}

		var fallbackDocs []*domain.ProductCatalogDoc
		for _, p := range products {
			variants := []domain.PackagingVariant{
				{Unit: "pcs", ConversionToBase: 1},
			}
			var promos []domain.ActivePromo

			lowerName := strings.ToLower(p.Name)
			if strings.Contains(lowerName, "minyak goreng") {
				variants = []domain.PackagingVariant{
					{Unit: "botol", ConversionToBase: 1},
					{Unit: "dus (isi 6)", ConversionToBase: 6},
				}
				promos = []domain.ActivePromo{
					{
						Name:       "Beli 5 Gratis 1",
						ValidUntil: time.Now().AddDate(0, 1, 0),
						MinQty:     5,
					},
				}
			} else if strings.Contains(lowerName, "beras") {
				variants = []domain.PackagingVariant{
					{Unit: "karung", ConversionToBase: 1},
					{Unit: "bal (isi 5)", ConversionToBase: 5},
				}
				promos = []domain.ActivePromo{
					{
						Name:            "Diskon Grosir 5%",
						ValidUntil:      time.Now().AddDate(0, 1, 0),
						MinQty:          10,
						DiscountPercent: 5.0,
					},
				}
			} else if strings.Contains(lowerName, "gula") {
				variants = []domain.PackagingVariant{
					{Unit: "bungkus", ConversionToBase: 1},
					{Unit: "karton (isi 24)", ConversionToBase: 24},
				}
			}

			doc, err := domain.NewProductCatalogDoc(
				p.ID,
				p.Name,
				p.Category,
				variants,
				promos,
			)
			if err == nil {
				fallbackDocs = append(fallbackDocs, doc)
				if uc.catalogRepo != nil {
					_ = uc.catalogRepo.Save(ctx, doc)
				}
			}
		}
		return fallbackDocs, nil
	}

	return []*domain.ProductCatalogDoc{}, nil
}
