package domain

import (
	"context"
	"time"
)

// OrderFilter defines query filtering for orders.
type OrderFilter struct {
	StoreID    *string
	SalesRepID *string
	Status     *OrderStatus
	Limit      int
	Offset     int
}

// OrderRepository defines the outbound port for persisting, querying, and updating orders.
type OrderRepository interface {
	Save(ctx context.Context, order *Order) error
	SaveWithOutbox(ctx context.Context, order *Order, event *OutboxEvent) error
	// CreateWithOutbox stages a new order and event, runs beforeCommit, then commits.
	// On failure after the hook starts, compensate runs only if the order did not commit.
	CreateWithOutbox(ctx context.Context, order *Order, event *OutboxEvent, beforeCommit, compensate func(context.Context) error) error
	FindByID(ctx context.Context, id string) (*Order, error)
	FindAll(ctx context.Context, filter OrderFilter) ([]*Order, error)
	Update(ctx context.Context, order *Order) error
}

type OrderApprovalSnapshot struct {
	Status      OrderStatus
	Tier        ApprovalTier
	Level       ApprovalLevel
	TotalAmount float64
}

// OrderApprovalRepository commits one approval transition together with its audit entry and optional event.
type OrderApprovalRepository interface {
	FindByID(ctx context.Context, id string) (*Order, error)
	SaveApproval(ctx context.Context, order *Order, previous OrderApprovalSnapshot, audit *AuditTrailEntry, event *OutboxEvent) error
}

// AuditTrailRepository mendefinisikan port outbound untuk riwayat audit trail immutable.
type AuditTrailRepository interface {
	Save(ctx context.Context, entry *AuditTrailEntry) error
	FindByOrderID(ctx context.Context, orderID string) ([]AuditTrailEntry, error)
}

// ProductRepository defines the outbound port for master product catalog data access.
type ProductRepository interface {
	FindByID(ctx context.Context, id string) (*Product, error)
	FindBySKU(ctx context.Context, sku string) (*Product, error)
	FindAllActive(ctx context.Context) ([]*Product, error)
	FindAll(ctx context.Context) ([]*Product, error)
	Save(ctx context.Context, product *Product) error
	Delete(ctx context.Context, id string) (string, error)
}

// ProductPriceProvider defines the outbound port to retrieve the current base price of a product.
type ProductPriceProvider interface {
	GetPrice(ctx context.Context, productID string) (float64, error)
}

// StaffRepository defines the outbound port for staff data access.
type StaffRepository interface {
	FindByEmail(ctx context.Context, email string) (*Staff, error)
	FindByID(ctx context.Context, id string) (*Staff, error)
	FindAll(ctx context.Context) ([]*Staff, error)
	FindByRole(ctx context.Context, role StaffRole) ([]*Staff, error)
	Save(ctx context.Context, staff *Staff) error
}

// StoreRepository defines the outbound port for store data access.
type StoreRepository interface {
	FindByID(ctx context.Context, id string) (*Store, error)
	FindBySalesRepID(ctx context.Context, salesRepID string) ([]*Store, error)
	FindAll(ctx context.Context) ([]*Store, error)
	Save(ctx context.Context, store *Store) error
	Delete(ctx context.Context, id string) (string, error)
}

// TerritoryRepository defines the outbound port for territory data access.
type TerritoryRepository interface {
	FindByID(ctx context.Context, id string) (*Territory, error)
	FindByName(ctx context.Context, name string) (*Territory, error)
	FindAll(ctx context.Context) ([]*Territory, error)
	FindAllWithStats(ctx context.Context) ([]*TerritoryWithStats, error)
	Save(ctx context.Context, territory *Territory) error
	Delete(ctx context.Context, id string) error
}

// VisitRepository defines the outbound port for visit persistence and retrieval.
type VisitRepository interface {
	Save(ctx context.Context, visit *Visit) error
	FindByID(ctx context.Context, id string) (*Visit, error)
	FindBySalesRepAndDate(ctx context.Context, salesRepID string, date time.Time) ([]*Visit, error)
	FindActiveBySalesRep(ctx context.Context, salesRepID string) (*Visit, error)
}

// TokenClaims represents the decrypted payload of a validated JWT.
type TokenClaims struct {
	StaffID     string
	Email       string
	Name        string
	Role        StaffRole
	TerritoryID *string
}

// TokenProvider defines the outbound port for JWT issuance and verification.
type TokenProvider interface {
	GenerateToken(staff *Staff, ttl time.Duration) (string, error)
	ValidateToken(tokenString string) (*TokenClaims, error)
}

// WarehouseRepository defines the outbound port for warehouse lookup and inventory management.
type WarehouseRepository interface {
	FindIDByTerritoryID(ctx context.Context, territoryID string) (string, error)
	FindAll(ctx context.Context) ([]*Warehouse, error)
	FindByID(ctx context.Context, id string) (*Warehouse, error)
	ListWarehouseStocks(ctx context.Context, warehouseID string) ([]*WarehouseStockItem, error)
	AdjustStock(ctx context.Context, warehouseID, productID string, deltaQty float64, mutationType, notes string) (*WarehouseStockItem, error)
	EnsureProductStockEntries(ctx context.Context, productID string) error
}

// InventoryStockItem defines item to reserve in inventory-service.
type InventoryStockItem struct {
	ProductID string
	Qty       float64
}

// InventoryServiceClient defines the outbound port for gRPC inventory reservation calls.
type InventoryServiceClient interface {
	ReserveStock(ctx context.Context, orderID, warehouseID string, items []InventoryStockItem, ttlSeconds int) (bool, string, error)
	ConfirmStock(ctx context.Context, orderID string) (bool, string, error)
	ReleaseStock(ctx context.Context, orderID, reason string) (bool, error)
}

// OutboxRepository defines the outbound port for outbox event persistence and polling.
type OutboxRepository interface {
	Save(ctx context.Context, event *OutboxEvent) error
	FindPendingEvents(ctx context.Context, limit int) ([]*OutboxEvent, error)
	MarkSent(ctx context.Context, id string, sentAt time.Time) error
	RecordPublishFailure(ctx context.Context, id string) error
	MarkFailed(ctx context.Context, id string) error
}

// EventPublisher returns nil only after the broker acknowledges a routed message.
type EventPublisher interface {
	Publish(ctx context.Context, exchange, routingKey, messageID string, payload []byte) error
}

// ConflictRepository defines the outbound port for persisting and querying sync conflicts.
type ConflictRepository interface {
	Save(ctx context.Context, conflict *SyncConflictLog) error
	FindByDeviceID(ctx context.Context, deviceID string) ([]*SyncConflictLog, error)
}

// CatalogRepository defines the outbound port for accessing the rich MongoDB product catalog.
type CatalogRepository interface {
	Save(ctx context.Context, catalog *ProductCatalogDoc) error
	FindAll(ctx context.Context) ([]*ProductCatalogDoc, error)
	FindByProductID(ctx context.Context, productID string) (*ProductCatalogDoc, error)
}

// ReportRepository defines the outbound port for persisting and querying territory sales reports in MongoDB.
type ReportRepository interface {
	UpsertReport(ctx context.Context, report *SalesReportByTerritoryDoc) error
	FindByTerritoryAndPeriod(ctx context.Context, territoryID, period string) (*SalesReportByTerritoryDoc, error)
	FindAllByPeriod(ctx context.Context, period string) ([]*SalesReportByTerritoryDoc, error)
}

// ReportAggregatorRepository defines the outbound port for calculating territory aggregates from transactional PostgreSQL.
type ReportAggregatorRepository interface {
	AggregateTerritoryReport(ctx context.Context, territoryID, period string) (*SalesReportByTerritoryDoc, error)
	ListTerritoryIDs(ctx context.Context) ([]string, error)
}

// PaymentRepository defines the outbound port for payment collection persistence and lookup.
type PaymentRepository interface {
	Save(ctx context.Context, payment *PaymentCollection) error
	SaveWithOutboxAndOrderStatus(ctx context.Context, payment *PaymentCollection, order *Order, event *OutboxEvent) error
	FindByID(ctx context.Context, id string) (*PaymentCollection, error)
	FindByIdempotencyKey(ctx context.Context, key string) (*PaymentCollection, error)
	FindByOrderID(ctx context.Context, orderID string) ([]*PaymentCollection, error)
	SumCollectedAmountByOrderID(ctx context.Context, orderID string) (float64, error)
}

// CreditRiskAssessment represents the AI-evaluated credit risk evaluation result.
type CreditRiskAssessment struct {
	StoreID              string
	RiskScore            float64
	RiskTier             string // "LOW", "MEDIUM", "HIGH"
	Decision             string // "APPROVE", "SUPERVISOR_APPROVAL_REQUIRED", "FORCE_COD"
	CreditLimit          float64
	CurrentBalance       float64
	RemainingCredit      float64
	OverdueInvoicesCount int32
	MaxDaysPastDue       float64
	Reasoning            string
}

// CreditRiskEvaluator defines the outbound port to evaluate B2B store credit risk via AI Service.
type CreditRiskEvaluator interface {
	EvaluateCreditRisk(ctx context.Context, storeID string, orderAmount float64) (*CreditRiskAssessment, error)
}
