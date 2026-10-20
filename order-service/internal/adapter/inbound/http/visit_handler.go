package http

import (
	"errors"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type CheckinRequestBody struct {
	ID              string    `json:"id,omitempty"`
	StoreID         string    `json:"store_id"`
	CheckinAtClient time.Time `json:"checkin_at_client"`
	CheckinLat      float64   `json:"checkin_lat"`
	CheckinLng      float64   `json:"checkin_lng"`
}

type CheckoutRequestBody struct {
	CheckoutAtClient time.Time `json:"checkout_at_client"`
}

// VisitHandler handles HTTP requests related to visits and check-ins.
type VisitHandler struct {
	checkinUseCase   *application.CheckinVisitUseCase
	checkoutUseCase  *application.CheckoutVisitUseCase
	getVisitsUseCase *application.GetVisitsUseCase
}

// NewVisitHandler creates a new instance of VisitHandler.
func NewVisitHandler(
	checkinUseCase *application.CheckinVisitUseCase,
	checkoutUseCase *application.CheckoutVisitUseCase,
	getVisitsUseCase *application.GetVisitsUseCase,
) *VisitHandler {
	return &VisitHandler{
		checkinUseCase:   checkinUseCase,
		checkoutUseCase:  checkoutUseCase,
		getVisitsUseCase: getVisitsUseCase,
	}
}

// Checkin handles POST /api/v1/visits/checkin
func (h *VisitHandler) Checkin(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	var req CheckinRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload"})
	}

	output, err := h.checkinUseCase.Execute(c.UserContext(), application.CheckinVisitInput{
		VisitID:         req.ID,
		StoreID:         req.StoreID,
		SalesRepID:      claims.StaffID,
		CheckinAtClient: req.CheckinAtClient,
		CheckinLat:      req.CheckinLat,
		CheckinLng:      req.CheckinLng,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrInvalidCoordinates), errors.Is(err, domain.ErrEmptyVisitStoreID), errors.Is(err, domain.ErrInvalidCheckinTime):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		case strings.Contains(err.Error(), "store not found"):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusCreated).JSON(output)
}

// GetTodayVisits handles GET /api/v1/visits/today
func (h *VisitHandler) GetTodayVisits(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	visits, err := h.getVisitsUseCase.GetTodayVisits(c.UserContext(), claims.StaffID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(fiber.StatusOK).JSON(visits)
}

// Checkout handles POST /api/v1/visits/:id/checkout
func (h *VisitHandler) Checkout(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	// RBAC check: only sales_rep can check out their visits
	if claims.Role != domain.RoleSalesRep {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "only sales_rep can check out visits"})
	}

	visitID := c.Params("id")
	var req CheckoutRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload"})
	}

	output, err := h.checkoutUseCase.Execute(c.UserContext(), application.CheckoutVisitInput{
		VisitID:          visitID,
		SalesRepID:       claims.StaffID,
		CheckoutAtClient: req.CheckoutAtClient,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrVisitNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrUnauthorizedVisitAccess):
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrInvalidCheckoutTime):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrVisitAlreadyCheckedOut):
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusOK).JSON(output)
}

// GetVisitByID handles GET /api/v1/visits/:id
func (h *VisitHandler) GetVisitByID(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	visitID := c.Params("id")
	visit, err := h.getVisitsUseCase.GetByID(c.UserContext(), visitID)
	if err != nil {
		if errors.Is(err, domain.ErrVisitNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	// If user is sales rep, ensure it's their visit (supervisors and owner can view any visit)
	if claims.Role == domain.RoleSalesRep && visit.SalesRepID != claims.StaffID {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "forbidden: cannot view other sales rep's visit"})
	}

	return c.Status(fiber.StatusOK).JSON(visit)
}
