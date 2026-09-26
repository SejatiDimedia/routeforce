package domain

import (
	"errors"
	"strings"
	"time"
)

var (
	ErrEmptyProductIDInCatalog   = errors.New("product_id in catalog cannot be empty")
	ErrEmptyProductNameInCatalog = errors.New("product name in catalog cannot be empty")
)

type PackagingVariant struct {
	Unit             string `json:"unit" bson:"unit"`
	ConversionToBase int    `json:"conversion_to_base" bson:"conversion_to_base"`
}

type ActivePromo struct {
	Name            string    `json:"name" bson:"name"`
	ValidUntil      time.Time `json:"valid_until" bson:"valid_until"`
	MinQty          int       `json:"min_qty" bson:"min_qty"`
	DiscountPercent float64   `json:"discount_percent,omitempty" bson:"discount_percent,omitempty"`
}

type ProductCatalogDoc struct {
	ID                string             `json:"id,omitempty" bson:"_id,omitempty"`
	ProductID         string             `json:"product_id" bson:"product_id"`
	Name              string             `json:"name" bson:"name"`
	Category          string             `json:"category" bson:"category"`
	PackagingVariants []PackagingVariant `json:"packaging_variants" bson:"packaging_variants"`
	ActivePromos      []ActivePromo      `json:"active_promos" bson:"active_promos"`
	UpdatedAt         time.Time          `json:"updated_at" bson:"updated_at"`
}

func NewProductCatalogDoc(
	productID string,
	name string,
	category string,
	variants []PackagingVariant,
	promos []ActivePromo,
) (*ProductCatalogDoc, error) {
	if strings.TrimSpace(productID) == "" {
		return nil, ErrEmptyProductIDInCatalog
	}
	if strings.TrimSpace(name) == "" {
		return nil, ErrEmptyProductNameInCatalog
	}

	if variants == nil {
		variants = []PackagingVariant{}
	}
	if promos == nil {
		promos = []ActivePromo{}
	}

	return &ProductCatalogDoc{
		ProductID:         strings.TrimSpace(productID),
		Name:              strings.TrimSpace(name),
		Category:          strings.TrimSpace(category),
		PackagingVariants: variants,
		ActivePromos:      promos,
		UpdatedAt:         time.Now().UTC(),
	}, nil
}
