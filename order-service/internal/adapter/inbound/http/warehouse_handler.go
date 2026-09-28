package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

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

// HandleWarehouses handles:
// - GET  /api/v1/warehouses
// - GET  /api/v1/warehouses/{id}
// - GET  /api/v1/warehouses/{id}/stocks
// - POST /api/v1/warehouses/{id}/stocks/adjust
func (h *WarehouseHandler) HandleWarehouses(w http.ResponseWriter, r *http.Request) {
	path := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/v1/warehouses"), "/")

	if path == "" {
		if r.Method != http.MethodGet {
			respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}

		warehouses, err := h.manageStockUseCase.ListWarehouses(r.Context())
		if err != nil {
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to list warehouses: " + err.Error()})
			return
		}
		respondJSON(w, http.StatusOK, warehouses)
		return
	}

	parts := strings.Split(path, "/")
	warehouseID := parts[0]

	// /api/v1/warehouses/{id}/stocks/adjust
	if len(parts) >= 3 && parts[1] == "stocks" && parts[2] == "adjust" {
		if r.Method != http.MethodPost {
			respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}

		var req AdjustStockRequestBody
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload: " + err.Error()})
			return
		}

		updatedItem, err := h.manageStockUseCase.AdjustStock(r.Context(), application.AdjustStockInput{
			WarehouseID: warehouseID,
			ProductID:   req.ProductID,
			DeltaQty:    req.DeltaQty,
			Type:        req.Type,
			Reason:      req.Reason,
		})
		if err != nil {
			switch {
			case errors.Is(err, domain.ErrInvalidStockDelta):
				respondJSON(w, http.StatusBadRequest, map[string]string{"error": "resulting stock cannot be negative"})
			case errors.Is(err, domain.ErrWarehouseNotFound):
				respondJSON(w, http.StatusNotFound, map[string]string{"error": "warehouse not found"})
			default:
				respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			}
			return
		}

		respondJSON(w, http.StatusOK, updatedItem)
		return
	}

	// /api/v1/warehouses/{id}/stocks
	if len(parts) >= 2 && parts[1] == "stocks" {
		if r.Method != http.MethodGet {
			respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}

		stocks, err := h.manageStockUseCase.ListWarehouseStocks(r.Context(), warehouseID)
		if err != nil {
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to list warehouse stocks: " + err.Error()})
			return
		}

		respondJSON(w, http.StatusOK, stocks)
		return
	}

	// /api/v1/warehouses/{id}
	if len(parts) == 1 {
		if r.Method != http.MethodGet {
			respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}

		wh, err := h.warehouseRepo.FindByID(r.Context(), warehouseID)
		if err != nil {
			if errors.Is(err, domain.ErrWarehouseNotFound) {
				respondJSON(w, http.StatusNotFound, map[string]string{"error": "warehouse not found"})
				return
			}
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		respondJSON(w, http.StatusOK, wh)
		return
	}

	respondJSON(w, http.StatusNotFound, map[string]string{"error": "endpoint not found"})
}
