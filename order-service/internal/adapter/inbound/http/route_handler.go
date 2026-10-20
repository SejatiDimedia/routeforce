package http

import (
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"

	"routeforce/order-service/internal/application"
)

// RouteHandler handles route and tracking-related HTTP requests.
type RouteHandler struct {
	trackingUseCase *application.GetRouteTrackingUseCase
}

// NewRouteHandler creates a new instance of RouteHandler.
func NewRouteHandler(trackingUseCase *application.GetRouteTrackingUseCase) *RouteHandler {
	return &RouteHandler{
		trackingUseCase: trackingUseCase,
	}
}

// HandleTracking handles GET /api/v1/routes/tracking?sales_rep_id=...&date=...&threshold=...
func (h *RouteHandler) HandleTracking(c *fiber.Ctx) error {
	salesRepID := strings.TrimSpace(c.Query("sales_rep_id"))
	if salesRepID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "sales_rep_id query parameter is required",
		})
	}

	dateStr := strings.TrimSpace(c.Query("date"))
	targetDate := time.Now().UTC()
	if dateStr != "" {
		parsed, err := time.Parse("2006-01-02", dateStr)
		if err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error": "invalid date format, expected YYYY-MM-DD",
			})
		}
		targetDate = parsed
	}

	threshold := 100.0 // Default 100 meters
	if thStr := strings.TrimSpace(c.Query("threshold")); thStr != "" {
		if val, err := strconv.ParseFloat(thStr, 64); err == nil && val > 0 {
			threshold = val
		}
	}

	result, err := h.trackingUseCase.Execute(c.UserContext(), salesRepID, targetDate, threshold)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(fiber.StatusOK).JSON(result)
}
