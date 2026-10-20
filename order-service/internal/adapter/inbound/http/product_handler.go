package http

import (
	"errors"
	"strings"

	"github.com/gofiber/fiber/v2"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

// ProductHandler handles HTTP requests related to the master product catalog.
type ProductHandler struct {
	listProductsUseCase  *application.ListProductsUseCase
	createProductUseCase *application.CreateProductUseCase
	updateProductUseCase *application.UpdateProductUseCase
	deleteProductUseCase *application.DeleteProductUseCase
	productRepo          domain.ProductRepository
}

// NewProductHandler creates a new ProductHandler instance.
func NewProductHandler(
	listProductsUseCase *application.ListProductsUseCase,
	createProductUseCase *application.CreateProductUseCase,
	updateProductUseCase *application.UpdateProductUseCase,
	deleteProductUseCase *application.DeleteProductUseCase,
	productRepo domain.ProductRepository,
) *ProductHandler {
	return &ProductHandler{
		listProductsUseCase:  listProductsUseCase,
		createProductUseCase: createProductUseCase,
		updateProductUseCase: updateProductUseCase,
		deleteProductUseCase: deleteProductUseCase,
		productRepo:          productRepo,
	}
}

type CreateProductRequestBody struct {
	SKU       string  `json:"sku"`
	Name      string  `json:"name"`
	Category  string  `json:"category"`
	BasePrice float64 `json:"base_price"`
}

type UpdateProductRequestBody struct {
	SKU       *string  `json:"sku,omitempty"`
	Name      *string  `json:"name,omitempty"`
	Category  *string  `json:"category,omitempty"`
	BasePrice *float64 `json:"base_price,omitempty"`
	IsActive  *bool    `json:"is_active,omitempty"`
}

// ListProducts handles GET /api/v1/products
func (h *ProductHandler) ListProducts(c *fiber.Ctx) error {
	// If ?all=true is requested by admin, return all active and inactive products
	if c.Query("all") == "true" && h.productRepo != nil {
		products, err := h.productRepo.FindAll(c.UserContext())
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error": "failed to list all products: " + err.Error(),
			})
		}
		return c.Status(fiber.StatusOK).JSON(products)
	}

	// Default: list active products
	products, err := h.listProductsUseCase.Execute(c.UserContext())
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	return c.Status(fiber.StatusOK).JSON(products)
}

// CreateProduct handles POST /api/v1/products
func (h *ProductHandler) CreateProduct(c *fiber.Ctx) error {
	var req CreateProductRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "invalid json payload: " + err.Error(),
		})
	}

	product, err := h.createProductUseCase.Execute(c.UserContext(), application.CreateProductInput{
		SKU:       req.SKU,
		Name:      req.Name,
		Category:  req.Category,
		BasePrice: req.BasePrice,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrEmptyProductSKU), errors.Is(err, domain.ErrEmptyProductName), errors.Is(err, domain.ErrInvalidBasePrice):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		case strings.Contains(strings.ToLower(err.Error()), "already exists"):
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusCreated).JSON(product)
}

// GetProduct handles GET /api/v1/products/:id
func (h *ProductHandler) GetProduct(c *fiber.Ctx) error {
	productID := c.Params("id")
	product, err := h.productRepo.FindByID(c.UserContext(), productID)
	if err != nil {
		if errors.Is(err, domain.ErrProductNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "product not found"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	return c.Status(fiber.StatusOK).JSON(product)
}

// UpdateProduct handles PUT /api/v1/products/:id
func (h *ProductHandler) UpdateProduct(c *fiber.Ctx) error {
	productID := c.Params("id")
	var req UpdateProductRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "invalid json payload: " + err.Error(),
		})
	}

	updated, err := h.updateProductUseCase.Execute(c.UserContext(), application.UpdateProductInput{
		ProductID: productID,
		SKU:       req.SKU,
		Name:      req.Name,
		Category:  req.Category,
		BasePrice: req.BasePrice,
		IsActive:  req.IsActive,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrProductNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "product not found"})
		case errors.Is(err, domain.ErrEmptyProductSKU), errors.Is(err, domain.ErrEmptyProductName), errors.Is(err, domain.ErrInvalidBasePrice):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		case strings.Contains(strings.ToLower(err.Error()), "already in use"):
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusOK).JSON(updated)
}

// DeleteProduct handles DELETE /api/v1/products/:id
func (h *ProductHandler) DeleteProduct(c *fiber.Ctx) error {
	productID := c.Params("id")
	out, err := h.deleteProductUseCase.Execute(c.UserContext(), application.DeleteProductInput{
		ProductID: productID,
	})
	if err != nil {
		if errors.Is(err, domain.ErrProductNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "product not found"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(fiber.StatusOK).JSON(out)
}
