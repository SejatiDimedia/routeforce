package http

import (
	"errors"

	"github.com/gofiber/fiber/v2"

	"routeforce/order-service/internal/application"
)

type SyncHandler struct {
	syncBatchUseCase *application.SyncBatchUseCase
}

func NewSyncHandler(syncBatchUseCase *application.SyncBatchUseCase) *SyncHandler {
	return &SyncHandler{
		syncBatchUseCase: syncBatchUseCase,
	}
}

// HandleSyncBatch handles POST /api/v1/sync/batch
func (h *SyncHandler) HandleSyncBatch(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	var input application.SyncBatchInput
	if err := c.BodyParser(&input); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body: " + err.Error()})
	}

	input.SalesRepID = claims.StaffID

	output, err := h.syncBatchUseCase.Execute(c.UserContext(), input)
	if err != nil {
		if errors.Is(err, application.ErrEmptyDeviceID) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		}
		if errors.Is(err, application.ErrCreditRiskUnavailable) || errors.Is(err, application.ErrInventoryUnavailable) {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"error": err.Error()})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "internal sync error: " + err.Error()})
	}

	statusCode := fiber.StatusOK
	if output.HasConflicts {
		statusCode = fiber.StatusMultiStatus // 207 Multi-Status
	}

	return c.Status(statusCode).JSON(output)
}
