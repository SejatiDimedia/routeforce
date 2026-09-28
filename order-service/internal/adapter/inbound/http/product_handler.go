package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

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

// HandleProducts handles GET/POST /api/v1/products and GET/PUT /api/v1/products/{id}
func (h *ProductHandler) HandleProducts(w http.ResponseWriter, r *http.Request) {
	path := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/v1/products"), "/")

	if path == "" {
		switch r.Method {
		case http.MethodGet:
			// If ?all=true is requested by admin, return all active and inactive products
			if r.URL.Query().Get("all") == "true" && h.productRepo != nil {
				products, err := h.productRepo.FindAll(r.Context())
				if err != nil {
					respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to list all products: " + err.Error()})
					return
				}
				respondJSON(w, http.StatusOK, products)
				return
			}

			// Default: list active products
			products, err := h.listProductsUseCase.Execute(r.Context())
			if err != nil {
				respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
				return
			}
			respondJSON(w, http.StatusOK, products)
			return

		case http.MethodPost:
			var req CreateProductRequestBody
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
				respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload: " + err.Error()})
				return
			}

			product, err := h.createProductUseCase.Execute(r.Context(), application.CreateProductInput{
				SKU:       req.SKU,
				Name:      req.Name,
				Category:  req.Category,
				BasePrice: req.BasePrice,
			})
			if err != nil {
				switch {
				case errors.Is(err, domain.ErrEmptyProductSKU), errors.Is(err, domain.ErrEmptyProductName), errors.Is(err, domain.ErrInvalidBasePrice):
					respondJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
				case strings.Contains(strings.ToLower(err.Error()), "already exists"):
					respondJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
				default:
					respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
				}
				return
			}

			respondJSON(w, http.StatusCreated, product)
			return

		default:
			respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}
	}

	productID := path
	switch r.Method {
	case http.MethodGet:
		product, err := h.productRepo.FindByID(r.Context(), productID)
		if err != nil {
			if errors.Is(err, domain.ErrProductNotFound) {
				respondJSON(w, http.StatusNotFound, map[string]string{"error": "product not found"})
				return
			}
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		respondJSON(w, http.StatusOK, product)
		return

	case http.MethodPut:
		var req UpdateProductRequestBody
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload: " + err.Error()})
			return
		}

		updated, err := h.updateProductUseCase.Execute(r.Context(), application.UpdateProductInput{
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
				respondJSON(w, http.StatusNotFound, map[string]string{"error": "product not found"})
			case errors.Is(err, domain.ErrEmptyProductSKU), errors.Is(err, domain.ErrEmptyProductName), errors.Is(err, domain.ErrInvalidBasePrice):
				respondJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			case strings.Contains(strings.ToLower(err.Error()), "already in use"):
				respondJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
			default:
				respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			}
			return
		}

		respondJSON(w, http.StatusOK, updated)
		return

	case http.MethodDelete:
		out, err := h.deleteProductUseCase.Execute(r.Context(), application.DeleteProductInput{
			ProductID: productID,
		})
		if err != nil {
			if errors.Is(err, domain.ErrProductNotFound) {
				respondJSON(w, http.StatusNotFound, map[string]string{"error": "product not found"})
				return
			}
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		respondJSON(w, http.StatusOK, out)
		return

	default:
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}
}

// HandleListProducts provides backward compatibility for GET /api/v1/products
func (h *ProductHandler) HandleListProducts(w http.ResponseWriter, r *http.Request) {
	h.HandleProducts(w, r)
}
