package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"
)

type StaffPostgresRepository struct {
	db *sql.DB
}

func NewStaffPostgresRepository(db *sql.DB) *StaffPostgresRepository {
	return &StaffPostgresRepository{db: db}
}

// FindByEmail finds a staff member by email address.
func (r *StaffPostgresRepository) FindByEmail(ctx context.Context, email string) (*domain.Staff, error) {
	query := `
		SELECT id, territory_id, name, email, password_hash, role, created_at
		FROM staff
		WHERE LOWER(email) = LOWER($1);
	`

	var (
		staff       domain.Staff
		territoryID sql.NullString
		roleStr     string
		createdAt   time.Time
	)

	err := r.db.QueryRowContext(ctx, query, email).Scan(
		&staff.ID,
		&territoryID,
		&staff.Name,
		&staff.Email,
		&staff.PasswordHash,
		&roleStr,
		&createdAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, domain.ErrStaffNotFound
		}
		return nil, fmt.Errorf("failed to query staff by email: %w", err)
	}

	if territoryID.Valid {
		staff.TerritoryID = &territoryID.String
	}
	staff.Role = domain.StaffRole(roleStr)
	staff.CreatedAt = createdAt

	return &staff, nil
}

// FindByID finds a staff member by UUID ID.
func (r *StaffPostgresRepository) FindByID(ctx context.Context, id string) (*domain.Staff, error) {
	query := `
		SELECT id, territory_id, name, email, password_hash, role, created_at
		FROM staff
		WHERE id = $1;
	`

	var (
		staff       domain.Staff
		territoryID sql.NullString
		roleStr     string
		createdAt   time.Time
	)

	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&staff.ID,
		&territoryID,
		&staff.Name,
		&staff.Email,
		&staff.PasswordHash,
		&roleStr,
		&createdAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, domain.ErrStaffNotFound
		}
		return nil, fmt.Errorf("failed to query staff by id: %w", err)
	}

	if territoryID.Valid {
		staff.TerritoryID = &territoryID.String
	}
	staff.Role = domain.StaffRole(roleStr)
	staff.CreatedAt = createdAt

	return &staff, nil
}

// Save inserts or updates a staff record.
func (r *StaffPostgresRepository) Save(ctx context.Context, staff *domain.Staff) error {
	query := `
		INSERT INTO staff (id, territory_id, name, email, password_hash, role, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		ON CONFLICT (id) DO UPDATE SET
			territory_id = EXCLUDED.territory_id,
			name = EXCLUDED.name,
			email = EXCLUDED.email,
			password_hash = EXCLUDED.password_hash,
			role = EXCLUDED.role;
	`

	_, err := r.db.ExecContext(
		ctx,
		query,
		staff.ID,
		staff.TerritoryID,
		staff.Name,
		staff.Email,
		staff.PasswordHash,
		string(staff.Role),
		staff.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to save staff: %w", err)
	}
	return nil
}

// StorePostgresRepository implements domain.StoreRepository
type StorePostgresRepository struct {
	db *sql.DB
}

func NewStorePostgresRepository(db *sql.DB) *StorePostgresRepository {
	return &StorePostgresRepository{db: db}
}

func (r *StorePostgresRepository) FindByID(ctx context.Context, id string) (*domain.Store, error) {
	query := `
		SELECT id, territory_id, assigned_sales_rep_id, name, address, latitude, longitude, credit_limit, created_at
		FROM store
		WHERE id = $1;
	`

	var (
		store     domain.Store
		repID     sql.NullString
		lat       sql.NullFloat64
		lng       sql.NullFloat64
		createdAt time.Time
	)

	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&store.ID,
		&store.TerritoryID,
		&repID,
		&store.Name,
		&store.Address,
		&lat,
		&lng,
		&store.CreditLimit,
		&createdAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, domain.ErrStoreNotFound
		}
		return nil, fmt.Errorf("failed to query store: %w", err)
	}

	if repID.Valid {
		store.AssignedSalesRepID = &repID.String
	}
	if lat.Valid {
		store.Latitude = lat.Float64
	}
	if lng.Valid {
		store.Longitude = lng.Float64
	}
	store.CreatedAt = createdAt

	return &store, nil
}

func (r *StorePostgresRepository) FindBySalesRepID(ctx context.Context, salesRepID string) ([]*domain.Store, error) {
	query := `
		SELECT id, territory_id, assigned_sales_rep_id, name, address, latitude, longitude, credit_limit, created_at
		FROM store
		WHERE assigned_sales_rep_id = $1
		ORDER BY name ASC;
	`

	rows, err := r.db.QueryContext(ctx, query, salesRepID)
	if err != nil {
		return nil, fmt.Errorf("failed to query stores by sales rep: %w", err)
	}
	defer rows.Close()

	stores := make([]*domain.Store, 0)
	for rows.Next() {
		var (
			store     domain.Store
			repID     sql.NullString
			lat       sql.NullFloat64
			lng       sql.NullFloat64
			createdAt time.Time
		)

		if err := rows.Scan(
			&store.ID,
			&store.TerritoryID,
			&repID,
			&store.Name,
			&store.Address,
			&lat,
			&lng,
			&store.CreditLimit,
			&createdAt,
		); err != nil {
			return nil, err
		}

		if repID.Valid {
			store.AssignedSalesRepID = &repID.String
		}
		if lat.Valid {
			store.Latitude = lat.Float64
		}
		if lng.Valid {
			store.Longitude = lng.Float64
		}
		store.CreatedAt = createdAt

		stores = append(stores, &store)
	}

	return stores, nil
}

func (r *StorePostgresRepository) FindAll(ctx context.Context) ([]*domain.Store, error) {
	query := `
		SELECT id, territory_id, assigned_sales_rep_id, name, address, latitude, longitude, credit_limit, created_at
		FROM store
		ORDER BY name ASC;
	`

	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("failed to query all stores: %w", err)
	}
	defer rows.Close()

	stores := make([]*domain.Store, 0)
	for rows.Next() {
		var (
			store     domain.Store
			repID     sql.NullString
			lat       sql.NullFloat64
			lng       sql.NullFloat64
			createdAt time.Time
		)

		if err := rows.Scan(
			&store.ID,
			&store.TerritoryID,
			&repID,
			&store.Name,
			&store.Address,
			&lat,
			&lng,
			&store.CreditLimit,
			&createdAt,
		); err != nil {
			return nil, err
		}

		if repID.Valid {
			store.AssignedSalesRepID = &repID.String
		}
		if lat.Valid {
			store.Latitude = lat.Float64
		}
		if lng.Valid {
			store.Longitude = lng.Float64
		}
		store.CreatedAt = createdAt

		stores = append(stores, &store)
	}

	return stores, nil
}

func (r *StorePostgresRepository) Save(ctx context.Context, store *domain.Store) error {
	query := `
		INSERT INTO store (id, territory_id, assigned_sales_rep_id, name, address, latitude, longitude, credit_limit, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		ON CONFLICT (id) DO UPDATE SET
			territory_id = EXCLUDED.territory_id,
			assigned_sales_rep_id = EXCLUDED.assigned_sales_rep_id,
			name = EXCLUDED.name,
			address = EXCLUDED.address,
			latitude = EXCLUDED.latitude,
			longitude = EXCLUDED.longitude,
			credit_limit = EXCLUDED.credit_limit;
	`

	_, err := r.db.ExecContext(
		ctx,
		query,
		store.ID,
		store.TerritoryID,
		store.AssignedSalesRepID,
		store.Name,
		store.Address,
		store.Latitude,
		store.Longitude,
		store.CreditLimit,
		store.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to save store: %w", err)
	}
	return nil
}

// TerritoryPostgresRepository implements domain.TerritoryRepository
type TerritoryPostgresRepository struct {
	db *sql.DB
}

func NewTerritoryPostgresRepository(db *sql.DB) *TerritoryPostgresRepository {
	return &TerritoryPostgresRepository{db: db}
}

func (r *TerritoryPostgresRepository) FindByID(ctx context.Context, id string) (*domain.Territory, error) {
	query := `SELECT id, name, created_at FROM territory WHERE id = $1;`
	var t domain.Territory
	err := r.db.QueryRowContext(ctx, query, id).Scan(&t.ID, &t.Name, &t.CreatedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, domain.ErrTerritoryNotFound
		}
		return nil, err
	}
	return &t, nil
}

func (r *TerritoryPostgresRepository) FindAll(ctx context.Context) ([]*domain.Territory, error) {
	query := `SELECT id, name, created_at FROM territory ORDER BY name ASC;`
	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	territories := make([]*domain.Territory, 0)
	for rows.Next() {
		var t domain.Territory
		if err := rows.Scan(&t.ID, &t.Name, &t.CreatedAt); err != nil {
			return nil, err
		}
		territories = append(territories, &t)
	}
	return territories, nil
}

func (r *TerritoryPostgresRepository) Save(ctx context.Context, territory *domain.Territory) error {
	query := `
		INSERT INTO territory (id, name, created_at)
		VALUES ($1, $2, $3)
		ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
	`
	_, err := r.db.ExecContext(ctx, query, territory.ID, territory.Name, territory.CreatedAt)
	return err
}
