package http

import (
	"net/http"

	"routeforce/order-service/internal/application"
)

// ProductHandler handles HTTP requests related to the product catalog.
type ProductHandler struct {
	listProductsUseCase *application.ListProductsUseCase
}

// NewProductHandler creates a new ProductHandler instance.
func NewProductHandler(listProductsUseCase *application.ListProductsUseCase) *ProductHandler {
	return &ProductHandler{
		listProductsUseCase: listProductsUseCase,
	}
}

// HandleListProducts handles GET /api/v1/products
func (h *ProductHandler) HandleListProducts(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	products, err := h.listProductsUseCase.Execute(r.Context())
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	respondJSON(w, http.StatusOK, products)
}
