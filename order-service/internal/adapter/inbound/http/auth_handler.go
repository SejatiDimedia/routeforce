package http

import (
	"errors"

	"github.com/gofiber/fiber/v2"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type AuthHandler struct {
	loginUseCase       *application.LoginUseCase
	assignStoreUseCase *application.AssignStoreUseCase
	storeRepo          domain.StoreRepository
}

func NewAuthHandler(
	loginUseCase *application.LoginUseCase,
	assignStoreUseCase *application.AssignStoreUseCase,
	storeRepo domain.StoreRepository,
) *AuthHandler {
	return &AuthHandler{
		loginUseCase:       loginUseCase,
		assignStoreUseCase: assignStoreUseCase,
		storeRepo:          storeRepo,
	}
}

type LoginRequestBody struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// HandleLogin handles POST /api/v1/auth/login
func (h *AuthHandler) HandleLogin(c *fiber.Ctx) error {
	var req LoginRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload"})
	}

	output, err := h.loginUseCase.Execute(c.UserContext(), application.LoginInput{
		Email:    req.Email,
		Password: req.Password,
	})
	if err != nil {
		if errors.Is(err, domain.ErrInvalidCredentials) {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "invalid email or password"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "internal server error"})
	}

	return c.Status(fiber.StatusOK).JSON(output)
}

// HandleProfile handles GET /api/v1/staff/profile
func (h *AuthHandler) HandleProfile(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"staff_id":     claims.StaffID,
		"name":         claims.Name,
		"email":        claims.Email,
		"role":         claims.Role,
		"territory_id": claims.TerritoryID,
	})
}

type AssignStoreRequestBody struct {
	SalesRepID string `json:"sales_rep_id"`
}

// HandleAssignStore handles POST /api/v1/stores/:id/assign
func (h *AuthHandler) HandleAssignStore(c *fiber.Ctx) error {
	storeID := c.Params("id")
	if storeID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "store id is required"})
	}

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

// HandleRoutesToday handles GET /api/v1/routes/today (for sales_rep)
func (h *AuthHandler) HandleRoutesToday(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	stores, err := h.storeRepo.FindBySalesRepID(c.UserContext(), claims.StaffID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to query route stores"})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"sales_rep_id": claims.StaffID,
		"stores_count": len(stores),
		"stores":       stores,
	})
}
