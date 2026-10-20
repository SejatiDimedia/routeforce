package http

import (
	"github.com/gofiber/fiber/v2"

	"routeforce/order-service/internal/application"
)

type CatalogHandler struct {
	getCatalogUC *application.GetCatalogUseCase
}

func NewCatalogHandler(getCatalogUC *application.GetCatalogUseCase) *CatalogHandler {
	return &CatalogHandler{
		getCatalogUC: getCatalogUC,
	}
}

// HandleGetCatalog handles GET /api/v1/catalog/products
func (h *CatalogHandler) HandleGetCatalog(c *fiber.Ctx) error {
	catalog, err := h.getCatalogUC.Execute(c.UserContext())
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to retrieve product catalog: " + err.Error(),
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"data": catalog,
	})
}
