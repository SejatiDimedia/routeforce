package http

import (
	"errors"
	"strings"

	"github.com/gofiber/fiber/v2"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type StoreHandler struct {
	createStoreUseCase     *application.CreateStoreUseCase
	updateStoreUseCase     *application.UpdateStoreUseCase
	assignStoreUseCase     *application.AssignStoreUseCase
	deleteStoreUseCase     *application.DeleteStoreUseCase
	createTerritoryUseCase *application.CreateTerritoryUseCase
	updateTerritoryUseCase *application.UpdateTerritoryUseCase
	deleteTerritoryUseCase *application.DeleteTerritoryUseCase
	listTerritoriesUseCase *application.ListTerritoriesUseCase
	storeRepo              domain.StoreRepository
	territoryRepo          domain.TerritoryRepository
	staffRepo              domain.StaffRepository
}

func NewStoreHandler(
	createStoreUseCase *application.CreateStoreUseCase,
	updateStoreUseCase *application.UpdateStoreUseCase,
	assignStoreUseCase *application.AssignStoreUseCase,
	deleteStoreUseCase *application.DeleteStoreUseCase,
	storeRepo domain.StoreRepository,
	territoryRepo domain.TerritoryRepository,
	staffRepo domain.StaffRepository,
) *StoreHandler {
	return &StoreHandler{
		createStoreUseCase: createStoreUseCase,
		updateStoreUseCase: updateStoreUseCase,
		assignStoreUseCase: assignStoreUseCase,
		deleteStoreUseCase: deleteStoreUseCase,
		storeRepo:          storeRepo,
		territoryRepo:      territoryRepo,
		staffRepo:          staffRepo,
	}
}

func (h *StoreHandler) WithTerritoryUseCases(
	createUC *application.CreateTerritoryUseCase,
	updateUC *application.UpdateTerritoryUseCase,
	deleteUC *application.DeleteTerritoryUseCase,
	listUC *application.ListTerritoriesUseCase,
) *StoreHandler {
	h.createTerritoryUseCase = createUC
	h.updateTerritoryUseCase = updateUC
	h.deleteTerritoryUseCase = deleteUC
	h.listTerritoriesUseCase = listUC
	return h
}

type CreateStoreRequestBody struct {
	Name               string  `json:"name"`
	Address            string  `json:"address"`
	TerritoryID        string  `json:"territory_id"`
	Latitude           float64 `json:"latitude"`
	Longitude          float64 `json:"longitude"`
	CreditLimit        float64 `json:"credit_limit"`
	AssignedSalesRepID *string `json:"assigned_sales_rep_id,omitempty"`
}

type UpdateStoreRequestBody struct {
	Name               *string  `json:"name,omitempty"`
	Address            *string  `json:"address,omitempty"`
	TerritoryID        *string  `json:"territory_id,omitempty"`
	Latitude           *float64 `json:"latitude,omitempty"`
	Longitude          *float64 `json:"longitude,omitempty"`
	CreditLimit        *float64 `json:"credit_limit,omitempty"`
	AssignedSalesRepID *string  `json:"assigned_sales_rep_id,omitempty"`
}

// ListStores handles GET /api/v1/stores
func (h *StoreHandler) ListStores(c *fiber.Ctx) error {
	stores, err := h.storeRepo.FindAll(c.UserContext())
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to list stores: " + err.Error(),
		})
	}
	return c.Status(fiber.StatusOK).JSON(stores)
}

// CreateStore handles POST /api/v1/stores
func (h *StoreHandler) CreateStore(c *fiber.Ctx) error {
	var req CreateStoreRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload: " + err.Error()})
	}

	store, err := h.createStoreUseCase.Execute(c.UserContext(), application.CreateStoreInput{
		Name:               req.Name,
		Address:            req.Address,
		TerritoryID:        req.TerritoryID,
		Latitude:           req.Latitude,
		Longitude:          req.Longitude,
		CreditLimit:        req.CreditLimit,
		AssignedSalesRepID: req.AssignedSalesRepID,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrEmptyStoreName), errors.Is(err, domain.ErrEmptyStoreAddress):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrTerritoryNotFound), errors.Is(err, domain.ErrStaffNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrInvalidStaffRole), errors.Is(err, domain.ErrTerritoryMismatch):
			return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusCreated).JSON(store)
}

// GetStore handles GET /api/v1/stores/:id
func (h *StoreHandler) GetStore(c *fiber.Ctx) error {
	storeID := c.Params("id")
	store, err := h.storeRepo.FindByID(c.UserContext(), storeID)
	if err != nil {
		if errors.Is(err, domain.ErrStoreNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "store not found"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	return c.Status(fiber.StatusOK).JSON(store)
}

// UpdateStore handles PUT /api/v1/stores/:id
func (h *StoreHandler) UpdateStore(c *fiber.Ctx) error {
	storeID := c.Params("id")
	var req UpdateStoreRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload: " + err.Error()})
	}

	updatedStore, err := h.updateStoreUseCase.Execute(c.UserContext(), application.UpdateStoreInput{
		StoreID:            storeID,
		Name:               req.Name,
		Address:            req.Address,
		TerritoryID:        req.TerritoryID,
		Latitude:           req.Latitude,
		Longitude:          req.Longitude,
		CreditLimit:        req.CreditLimit,
		AssignedSalesRepID: req.AssignedSalesRepID,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrStoreNotFound), errors.Is(err, domain.ErrStaffNotFound), errors.Is(err, domain.ErrTerritoryNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrInvalidStaffRole), errors.Is(err, domain.ErrTerritoryMismatch):
			return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusOK).JSON(updatedStore)
}

// DeleteStore handles DELETE /api/v1/stores/:id
func (h *StoreHandler) DeleteStore(c *fiber.Ctx) error {
	storeID := c.Params("id")
	out, err := h.deleteStoreUseCase.Execute(c.UserContext(), application.DeleteStoreInput{
		StoreID: storeID,
	})
	if err != nil {
		if errors.Is(err, domain.ErrStoreNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "store not found"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(fiber.StatusOK).JSON(out)
}

// AssignStore handles POST /api/v1/stores/:id/assign
func (h *StoreHandler) AssignStore(c *fiber.Ctx) error {
	storeID := c.Params("id")
	var req AssignStoreRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload"})
	}

	output, err := h.assignStoreUseCase.Execute(c.UserContext(), application.AssignStoreInput{
		StoreID:    storeID,
		SalesRepID: req.SalesRepID,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrStoreNotFound), errors.Is(err, domain.ErrStaffNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrInvalidStaffRole), errors.Is(err, domain.ErrTerritoryMismatch):
			return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusOK).JSON(output)
}

type TerritoryRequestBody struct {
	Name string `json:"name"`
}

// ListTerritories handles GET /api/v1/territories (?stats=true)
func (h *StoreHandler) ListTerritories(c *fiber.Ctx) error {
	statsParam := c.Query("stats")
	if statsParam == "true" && h.listTerritoriesUseCase != nil {
		territoriesWithStats, err := h.listTerritoriesUseCase.ListWithStats(c.UserContext())
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error": "failed to list territories with stats: " + err.Error(),
			})
		}
		return c.Status(fiber.StatusOK).JSON(territoriesWithStats)
	}

	if h.listTerritoriesUseCase != nil {
		territories, err := h.listTerritoriesUseCase.ListAll(c.UserContext())
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error": "failed to list territories: " + err.Error(),
			})
		}
		return c.Status(fiber.StatusOK).JSON(territories)
	}

	// Fallback directly to repo
	territories, err := h.territoryRepo.FindAll(c.UserContext())
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to list territories: " + err.Error(),
		})
	}
	return c.Status(fiber.StatusOK).JSON(territories)
}

// CreateTerritory handles POST /api/v1/territories
func (h *StoreHandler) CreateTerritory(c *fiber.Ctx) error {
	if h.createTerritoryUseCase == nil {
		return c.Status(fiber.StatusNotImplemented).JSON(fiber.Map{"error": "territory creation not configured"})
	}

	var req TerritoryRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload: " + err.Error()})
	}

	territory, err := h.createTerritoryUseCase.Execute(c.UserContext(), req.Name)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrEmptyTerritoryName):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrDuplicateTerritoryName):
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusCreated).JSON(territory)
}

// UpdateTerritory handles PUT /api/v1/territories/:id
func (h *StoreHandler) UpdateTerritory(c *fiber.Ctx) error {
	if h.updateTerritoryUseCase == nil {
		return c.Status(fiber.StatusNotImplemented).JSON(fiber.Map{"error": "territory update not configured"})
	}

	territoryID := c.Params("id")
	var req TerritoryRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload: " + err.Error()})
	}

	updatedTerritory, err := h.updateTerritoryUseCase.Execute(c.UserContext(), territoryID, req.Name)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrEmptyTerritoryName):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrTerritoryNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrDuplicateTerritoryName):
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusOK).JSON(updatedTerritory)
}

// DeleteTerritory handles DELETE /api/v1/territories/:id
func (h *StoreHandler) DeleteTerritory(c *fiber.Ctx) error {
	if h.deleteTerritoryUseCase == nil {
		return c.Status(fiber.StatusNotImplemented).JSON(fiber.Map{"error": "territory deletion not configured"})
	}

	territoryID := c.Params("id")
	err := h.deleteTerritoryUseCase.Execute(c.UserContext(), territoryID)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrTerritoryNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrTerritoryInUse) || strings.Contains(err.Error(), "cannot delete territory"):
			return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"status": "deleted",
		"id":     territoryID,
	})
}

type StaffDTO struct {
	ID          string           `json:"id"`
	TerritoryID *string          `json:"territory_id,omitempty"`
	Name        string           `json:"name"`
	Email       string           `json:"email"`
	Role        domain.StaffRole `json:"role"`
}

// ListStaff handles GET /api/v1/staff (optionally ?role=sales_rep)
func (h *StoreHandler) ListStaff(c *fiber.Ctx) error {
	roleParam := c.Query("role")
	var (
		staffList []*domain.Staff
		err       error
	)

	if roleParam != "" {
		staffList, err = h.staffRepo.FindByRole(c.UserContext(), domain.StaffRole(roleParam))
	} else {
		staffList, err = h.staffRepo.FindAll(c.UserContext())
	}

	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to list staff: " + err.Error(),
		})
	}

	dtos := make([]StaffDTO, len(staffList))
	for i, s := range staffList {
		dtos[i] = StaffDTO{
			ID:          s.ID,
			TerritoryID: s.TerritoryID,
			Name:        s.Name,
			Email:       s.Email,
			Role:        s.Role,
		}
	}

	return c.Status(fiber.StatusOK).JSON(dtos)
}
