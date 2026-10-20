package http

import (
	"errors"

	"github.com/gofiber/fiber/v2"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type WarehouseHandler struct {
	manageStockUseCase *application.ManageStockUseCase
	warehouseRepo      domain.WarehouseRepository
}

func NewWarehouseHandler(
	manageStockUseCase *application.ManageStockUseCase,
	warehouseRepo domain.WarehouseRepository,
) *WarehouseHandler {
	return &WarehouseHandler{
		manageStockUseCase: manageStockUseCase,
		warehouseRepo:      warehouseRepo,
	}
}

type AdjustStockRequestBody struct {
	ProductID string  `json:"product_id"`
	DeltaQty  float64 `json:"delta_qty"`
	Type      string  `json:"type"`   // "in", "adjustment", "out"
	Reason    string  `json:"reason"` // notes
}

// ListWarehouses handles GET /api/v1/warehouses
func (h *WarehouseHandler) ListWarehouses(c *fiber.Ctx) error {
	warehouses, err := h.manageStockUseCase.ListWarehouses(c.UserContext())
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to list warehouses: " + err.Error(),
		})
	}
	return c.Status(fiber.StatusOK).JSON(warehouses)
}

// GetWarehouse handles GET /api/v1/warehouses/:id
func (h *WarehouseHandler) GetWarehouse(c *fiber.Ctx) error {
	warehouseID := c.Params("id")
	wh, err := h.warehouseRepo.FindByID(c.UserContext(), warehouseID)
	if err != nil {
		if errors.Is(err, domain.ErrWarehouseNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "warehouse not found"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	return c.Status(fiber.StatusOK).JSON(wh)
}

// ListWarehouseStocks handles GET /api/v1/warehouses/:id/stocks
func (h *WarehouseHandler) ListWarehouseStocks(c *fiber.Ctx) error {
	warehouseID := c.Params("id")
	stocks, err := h.manageStockUseCase.ListWarehouseStocks(c.UserContext(), warehouseID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to list warehouse stocks: " + err.Error(),
		})
	}
	return c.Status(fiber.StatusOK).JSON(stocks)
}

// AdjustStock handles POST /api/v1/warehouses/:id/stocks/adjust
func (h *WarehouseHandler) AdjustStock(c *fiber.Ctx) error {
	warehouseID := c.Params("id")
	var req AdjustStockRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "invalid json payload: " + err.Error(),
		})
	}

	updatedItem, err := h.manageStockUseCase.AdjustStock(c.UserContext(), application.AdjustStockInput{
		WarehouseID: warehouseID,
		ProductID:   req.ProductID,
		DeltaQty:    req.DeltaQty,
		Type:        req.Type,
		Reason:      req.Reason,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrInvalidStockDelta):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "resulting stock cannot be negative"})
		case errors.Is(err, domain.ErrWarehouseNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "warehouse not found"})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusOK).JSON(updatedItem)
}
