package domain

import (
	"context"
	"time"
)

type StockRepository interface {
	FindWarehouseByID(ctx context.Context, id string) (*Warehouse, error)
	FindWarehouseByTerritoryID(ctx context.Context, territoryID string) (*Warehouse, error)
	GetStock(ctx context.Context, warehouseID, productID string) (*WarehouseStock, error)
	GetStockByID(ctx context.Context, warehouseStockID string) (*WarehouseStock, error)
	GetActiveReservedQty(ctx context.Context, warehouseStockID string) (float64, error)
	CreateReservation(ctx context.Context, res *StockReservation) error
	FindReservationsByOrderID(ctx context.Context, orderID string) ([]*StockReservation, error)
	ReleaseReservationsByOrderID(ctx context.Context, orderID string) error
	UpdateReservationStatus(ctx context.Context, id string, status ReservationStatus) error
	ConfirmReservationAndDeductStock(ctx context.Context, res *StockReservation, mutation *StockMutation) error
	ListWarehouseStocks(ctx context.Context, warehouseID string) ([]*WarehouseStock, error)
	ListMutations(ctx context.Context, warehouseStockID string) ([]*StockMutation, error)
}

type LockManager interface {
	// AcquireLock acquires a distributed mutex lock for the specified resource key.
	// Returns an unlock function and error.
	AcquireLock(ctx context.Context, key string, ttl time.Duration) (func(), error)
}
