package mongo

import (
	"context"
	"fmt"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	"routeforce/order-service/internal/domain"
)

type CatalogMongoRepository struct {
	collection *mongo.Collection
}

func NewCatalogMongoRepository(db *mongo.Database) *CatalogMongoRepository {
	return &CatalogMongoRepository{
		collection: db.Collection("product_catalog"),
	}
}

func (r *CatalogMongoRepository) Save(ctx context.Context, doc *domain.ProductCatalogDoc) error {
	filter := bson.M{"product_id": doc.ProductID}
	update := bson.M{
		"$set": bson.M{
			"product_id":         doc.ProductID,
			"name":               doc.Name,
			"category":           doc.Category,
			"packaging_variants": doc.PackagingVariants,
			"active_promos":      doc.ActivePromos,
			"updated_at":         time.Now().UTC(),
		},
	}
	opts := options.Update().SetUpsert(true)
	_, err := r.collection.UpdateOne(ctx, filter, update, opts)
	if err != nil {
		return fmt.Errorf("failed to upsert product_catalog doc: %w", err)
	}
	return nil
}

func (r *CatalogMongoRepository) FindAll(ctx context.Context) ([]*domain.ProductCatalogDoc, error) {
	cursor, err := r.collection.Find(ctx, bson.M{})
	if err != nil {
		return nil, fmt.Errorf("failed to query product_catalog: %w", err)
	}
	defer cursor.Close(ctx)

	var docs []*domain.ProductCatalogDoc
	if err := cursor.All(ctx, &docs); err != nil {
		return nil, fmt.Errorf("failed to decode product_catalog docs: %w", err)
	}
	return docs, nil
}

func (r *CatalogMongoRepository) FindByProductID(ctx context.Context, productID string) (*domain.ProductCatalogDoc, error) {
	var doc domain.ProductCatalogDoc
	err := r.collection.FindOne(ctx, bson.M{"product_id": productID}).Decode(&doc)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to find product_catalog doc: %w", err)
	}
	return &doc, nil
}
