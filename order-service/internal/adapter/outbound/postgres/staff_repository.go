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

// FindAll returns all staff members.
func (r *StaffPostgresRepository) FindAll(ctx context.Context) ([]*domain.Staff, error) {
	query := `
		SELECT id, territory_id, name, email, password_hash, role, created_at
		FROM staff
		ORDER BY name ASC;
	`
	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("failed to query all staff: %w", err)
	}
	defer rows.Close()

	staffList := make([]*domain.Staff, 0)
	for rows.Next() {
		var (
			s           domain.Staff
			territoryID sql.NullString
			roleStr     string
			createdAt   time.Time
		)

		if err := rows.Scan(
			&s.ID,
			&territoryID,
			&s.Name,
			&s.Email,
			&s.PasswordHash,
			&roleStr,
			&createdAt,
		); err != nil {
			return nil, err
		}

		if territoryID.Valid {
			s.TerritoryID = &territoryID.String
		}
		s.Role = domain.StaffRole(roleStr)
		s.CreatedAt = createdAt

		staffList = append(staffList, &s)
	}

	return staffList, nil
}

// FindByRole returns staff members filtered by role.
func (r *StaffPostgresRepository) FindByRole(ctx context.Context, role domain.StaffRole) ([]*domain.Staff, error) {
	query := `
		SELECT id, territory_id, name, email, password_hash, role, created_at
		FROM staff
		WHERE role = $1
		ORDER BY name ASC;
	`
	rows, err := r.db.QueryContext(ctx, query, string(role))
	if err != nil {
		return nil, fmt.Errorf("failed to query staff by role: %w", err)
	}
	defer rows.Close()

	staffList := make([]*domain.Staff, 0)
	for rows.Next() {
		var (
			s           domain.Staff
			territoryID sql.NullString
			roleStr     string
			createdAt   time.Time
		)

		if err := rows.Scan(
			&s.ID,
			&territoryID,
			&s.Name,
			&s.Email,
			&s.PasswordHash,
			&roleStr,
			&createdAt,
		); err != nil {
			return nil, err
		}

		if territoryID.Valid {
			s.TerritoryID = &territoryID.String
		}
		s.Role = domain.StaffRole(roleStr)
		s.CreatedAt = createdAt

		staffList = append(staffList, &s)
	}

	return staffList, nil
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
		SELECT id, territory_id, assigned_sales_rep_id, name, address, latitude, longitude, credit_limit, is_active, created_at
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
		&store.IsActive,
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
		SELECT id, territory_id, assigned_sales_rep_id, name, address, latitude, longitude, credit_limit, is_active, created_at
		FROM store
		WHERE assigned_sales_rep_id = $1 AND is_active = TRUE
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
			&store.IsActive,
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
		SELECT 
			s.id,
			s.territory_id,
			COALESCE(t.name, '') as territory_name,
			s.assigned_sales_rep_id,
			COALESCE(st.name, 'Unassigned') as sales_rep_name,
			s.name,
			s.address,
			s.latitude,
			s.longitude,
			s.credit_limit,
			s.is_active,
			s.created_at,
			EXISTS (
				SELECT 1 FROM visit v 
				WHERE v.store_id = s.id 
				  AND DATE(v.checkin_at_client) = CURRENT_DATE
			) as visited_today,
			(
				SELECT MAX(v.checkin_at_client) 
				FROM visit v 
				WHERE v.store_id = s.id
			) as last_visited_at
		FROM store s
		LEFT JOIN territory t ON s.territory_id = t.id
		LEFT JOIN staff st ON s.assigned_sales_rep_id = st.id
		ORDER BY s.name ASC;
	`

	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("failed to query all stores: %w", err)
	}
	defer rows.Close()

	stores := make([]*domain.Store, 0)
	for rows.Next() {
		var (
			store         domain.Store
			territoryName sql.NullString
			repID         sql.NullString
			repName       sql.NullString
			lat           sql.NullFloat64
			lng           sql.NullFloat64
			createdAt     time.Time
			visitedToday  bool
			lastVisitedAt sql.NullTime
		)

		if err := rows.Scan(
			&store.ID,
			&store.TerritoryID,
			&territoryName,
			&repID,
			&repName,
			&store.Name,
			&store.Address,
			&lat,
			&lng,
			&store.CreditLimit,
			&store.IsActive,
			&createdAt,
			&visitedToday,
			&lastVisitedAt,
		); err != nil {
			return nil, err
		}

		if territoryName.Valid {
			store.TerritoryName = territoryName.String
		}
		if repID.Valid {
			store.AssignedSalesRepID = &repID.String
		}
		if repName.Valid {
			store.SalesRepName = repName.String
		}
		if lat.Valid {
			store.Latitude = lat.Float64
		}
		if lng.Valid {
			store.Longitude = lng.Float64
		}
		store.CreatedAt = createdAt
		store.VisitedToday = visitedToday
		if lastVisitedAt.Valid {
			store.LastVisitedAt = &lastVisitedAt.Time
		}

		stores = append(stores, &store)
	}

	return stores, nil
}

func (r *StorePostgresRepository) Save(ctx context.Context, store *domain.Store) error {
	query := `
		INSERT INTO store (id, territory_id, assigned_sales_rep_id, name, address, latitude, longitude, credit_limit, is_active, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		ON CONFLICT (id) DO UPDATE SET
			territory_id = EXCLUDED.territory_id,
			assigned_sales_rep_id = EXCLUDED.assigned_sales_rep_id,
			name = EXCLUDED.name,
			address = EXCLUDED.address,
			latitude = EXCLUDED.latitude,
			longitude = EXCLUDED.longitude,
			credit_limit = EXCLUDED.credit_limit,
			is_active = EXCLUDED.is_active;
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
		store.IsActive,
		store.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to save store: %w", err)
	}
	return nil
}

// Delete deletes a store if it has no associated visits or orders.
// If it has historical visits or orders, it safely archives the store (is_active = false).
func (r *StorePostgresRepository) Delete(ctx context.Context, id string) (string, error) {
	// 1. Check if store exists
	_, err := r.FindByID(ctx, id)
	if err != nil {
		return "", err
	}

	// 2. Check orders and visits
	var orderCount int
	err = r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM "order" WHERE store_id = $1`, id).Scan(&orderCount)
	if err != nil {
		return "", fmt.Errorf("failed to check store orders: %w", err)
	}

	var visitCount int
	err = r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM visit WHERE store_id = $1`, id).Scan(&visitCount)
	if err != nil {
		return "", fmt.Errorf("failed to check store visits: %w", err)
	}

	if orderCount > 0 || visitCount > 0 {
		_, err = r.db.ExecContext(ctx, `UPDATE store SET is_active = FALSE WHERE id = $1`, id)
		if err != nil {
			return "", fmt.Errorf("failed to archive store: %w", err)
		}
		return "archived", nil
	}

	// No orders or visits: hard delete
	res, err := r.db.ExecContext(ctx, `DELETE FROM store WHERE id = $1`, id)
	if err != nil {
		return "", fmt.Errorf("failed to delete store: %w", err)
	}
	rowsAffected, _ := res.RowsAffected()
	if rowsAffected == 0 {
		return "", domain.ErrStoreNotFound
	}

	return "deleted", nil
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

func (r *TerritoryPostgresRepository) FindByName(ctx context.Context, name string) (*domain.Territory, error) {
	query := `SELECT id, name, created_at FROM territory WHERE LOWER(TRIM(name)) = LOWER(TRIM($1));`
	var t domain.Territory
	err := r.db.QueryRowContext(ctx, query, name).Scan(&t.ID, &t.Name, &t.CreatedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, domain.ErrTerritoryNotFound
		}
		return nil, fmt.Errorf("failed to query territory by name: %w", err)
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

func (r *TerritoryPostgresRepository) FindAllWithStats(ctx context.Context) ([]*domain.TerritoryWithStats, error) {
	query := `
		SELECT 
			t.id, 
			t.name, 
			t.created_at,
			COUNT(DISTINCT CASE WHEN s.is_active = TRUE THEN s.id END) as total_stores,
			COUNT(DISTINCT CASE WHEN st.role = 'sales_rep' THEN st.id END) as total_sales_reps,
			COUNT(DISTINCT w.id) as total_warehouses
		FROM territory t
		LEFT JOIN store s ON s.territory_id = t.id
		LEFT JOIN staff st ON st.territory_id = t.id
		LEFT JOIN warehouse w ON w.territory_id = t.id
		GROUP BY t.id, t.name, t.created_at
		ORDER BY t.name ASC;
	`
	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("failed to query territories with stats: %w", err)
	}
	defer rows.Close()

	results := make([]*domain.TerritoryWithStats, 0)
	for rows.Next() {
		var item domain.TerritoryWithStats
		if err := rows.Scan(
			&item.ID,
			&item.Name,
			&item.CreatedAt,
			&item.TotalStores,
			&item.TotalSalesReps,
			&item.TotalWarehouses,
		); err != nil {
			return nil, fmt.Errorf("failed to scan territory with stats: %w", err)
		}
		results = append(results, &item)
	}
	return results, nil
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

func (r *TerritoryPostgresRepository) Delete(ctx context.Context, id string) error {
	// 1. Ensure territory exists
	_, err := r.FindByID(ctx, id)
	if err != nil {
		return err
	}

	// 2. Check foreign key usages (store, staff, warehouse)
	var storeCount int
	err = r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM store WHERE territory_id = $1`, id).Scan(&storeCount)
	if err != nil {
		return fmt.Errorf("failed to check store territory constraints: %w", err)
	}
	if storeCount > 0 {
		return fmt.Errorf("cannot delete territory: %d store(s) are assigned to it", storeCount)
	}

	var staffCount int
	err = r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM staff WHERE territory_id = $1`, id).Scan(&staffCount)
	if err != nil {
		return fmt.Errorf("failed to check staff territory constraints: %w", err)
	}
	if staffCount > 0 {
		return fmt.Errorf("cannot delete territory: %d staff member(s) are assigned to it", staffCount)
	}

	var warehouseCount int
	err = r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM warehouse WHERE territory_id = $1`, id).Scan(&warehouseCount)
	if err != nil {
		return fmt.Errorf("failed to check warehouse territory constraints: %w", err)
	}
	if warehouseCount > 0 {
		return fmt.Errorf("cannot delete territory: %d warehouse(s) are assigned to it", warehouseCount)
	}

	// 3. Delete safely
	res, err := r.db.ExecContext(ctx, `DELETE FROM territory WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("failed to delete territory: %w", err)
	}
	rowsAffected, _ := res.RowsAffected()
	if rowsAffected == 0 {
		return domain.ErrTerritoryNotFound
	}

	return nil
}
