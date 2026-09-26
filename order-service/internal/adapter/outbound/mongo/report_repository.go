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

type ReportMongoRepository struct {
	collection *mongo.Collection
}

func NewReportMongoRepository(db *mongo.Database) *ReportMongoRepository {
	return &ReportMongoRepository{
		collection: db.Collection("sales_report_by_territory"),
	}
}

func (r *ReportMongoRepository) UpsertReport(ctx context.Context, report *domain.SalesReportByTerritoryDoc) error {
	filter := bson.M{
		"territory_id": report.TerritoryID,
		"period":       report.Period,
	}
	update := bson.M{
		"$set": bson.M{
			"territory_id":   report.TerritoryID,
			"territory_name": report.TerritoryName,
			"period":         report.Period,
			"total_revenue":  report.TotalRevenue,
			"total_orders":   report.TotalOrders,
			"top_products":   report.TopProducts,
			"store_coverage": report.StoreCoverage,
			"generated_at":   time.Now().UTC(),
		},
	}
	opts := options.Update().SetUpsert(true)
	_, err := r.collection.UpdateOne(ctx, filter, update, opts)
	if err != nil {
		return fmt.Errorf("failed to upsert sales_report_by_territory doc: %w", err)
	}
	return nil
}

func (r *ReportMongoRepository) FindByTerritoryAndPeriod(ctx context.Context, territoryID, period string) (*domain.SalesReportByTerritoryDoc, error) {
	var doc domain.SalesReportByTerritoryDoc
	filter := bson.M{
		"territory_id": territoryID,
		"period":       period,
	}
	err := r.collection.FindOne(ctx, filter).Decode(&doc)
	if err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to query sales_report_by_territory: %w", err)
	}
	return &doc, nil
}

func (r *ReportMongoRepository) FindAllByPeriod(ctx context.Context, period string) ([]*domain.SalesReportByTerritoryDoc, error) {
	filter := bson.M{}
	if period != "" {
		filter["period"] = period
	}
	cursor, err := r.collection.Find(ctx, filter)
	if err != nil {
		return nil, fmt.Errorf("failed to query sales_report_by_territory: %w", err)
	}
	defer cursor.Close(ctx)

	var docs []*domain.SalesReportByTerritoryDoc
	if err := cursor.All(ctx, &docs); err != nil {
		return nil, fmt.Errorf("failed to decode sales_report_by_territory docs: %w", err)
	}
	return docs, nil
}
