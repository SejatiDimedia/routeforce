package http

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"routeforce/inventory-service/internal/application"
	"routeforce/inventory-service/internal/domain"
)

type InventoryHttpHandler struct {
	stockRepo    domain.StockRepository
	reserveUC    *application.ReserveStockUseCase
	confirmUC    *application.ConfirmStockUseCase
	releaseUC    *application.ReleaseStockUseCase
	getStockUC   *application.GetStockUseCase
	notifService *application.WarehouseNotificationService
}

func NewInventoryHttpHandler(
	stockRepo domain.StockRepository,
	reserveUC *application.ReserveStockUseCase,
	confirmUC *application.ConfirmStockUseCase,
	releaseUC *application.ReleaseStockUseCase,
	getStockUC *application.GetStockUseCase,
) *InventoryHttpHandler {
	return &InventoryHttpHandler{
		stockRepo:  stockRepo,
		reserveUC:  reserveUC,
		confirmUC:  confirmUC,
		releaseUC:  releaseUC,
		getStockUC: getStockUC,
	}
}

func (h *InventoryHttpHandler) WithNotificationService(notifService *application.WarehouseNotificationService) *InventoryHttpHandler {
	h.notifService = notifService
	return h
}

func (h *InventoryHttpHandler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("/health", h.handleHealth)
	mux.HandleFunc("/healthz", h.handleHealth)
	mux.HandleFunc("/livez", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "alive"})
	})
	mux.HandleFunc("/readyz", h.handleHealth)
	mux.HandleFunc("/api/v1/inventory/reserve", h.handleReserve)
	mux.HandleFunc("/api/v1/inventory/confirm", h.handleConfirm)
	mux.HandleFunc("/api/v1/inventory/release", h.handleRelease)
	mux.HandleFunc("/api/v1/inventory/warehouses/", h.handleWarehouseRoutes)
	mux.HandleFunc("/api/v1/inventory/stocks/", h.handleStockRoutes)
	mux.HandleFunc("/api/v1/warehouse/notifications", h.handleWarehouseNotifications)
	mux.HandleFunc("/api/v1/warehouse/events", h.handleWarehouseEventsStream)
}

func (h *InventoryHttpHandler) handleHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "service": "inventory-service"})
}

func (h *InventoryHttpHandler) handleReserve(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	var req application.ReserveStockInput
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid request body"})
		return
	}

	out, err := h.reserveUC.Execute(r.Context(), req)
	if err != nil {
		if out != nil && !out.Success {
			writeJSON(w, http.StatusUnprocessableEntity, map[string]interface{}{"success": false, "reason": out.Reason})
			return
		}
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	writeJSON(w, http.StatusOK, out)
}

func (h *InventoryHttpHandler) handleConfirm(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	var req application.ConfirmStockInput
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid request body"})
		return
	}

	out, err := h.confirmUC.Execute(r.Context(), req)
	if err != nil {
		if out != nil && !out.Success {
			writeJSON(w, http.StatusUnprocessableEntity, map[string]interface{}{"success": false, "reason": out.Reason})
			return
		}
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	writeJSON(w, http.StatusOK, out)
}

func (h *InventoryHttpHandler) handleRelease(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	var req application.ReleaseStockInput
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid request body"})
		return
	}

	out, err := h.releaseUC.Execute(r.Context(), req)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	writeJSON(w, http.StatusOK, out)
}

func (h *InventoryHttpHandler) handleWarehouseRoutes(w http.ResponseWriter, r *http.Request) {
	// Pattern: /api/v1/inventory/warehouses/{id}/stocks
	path := strings.TrimPrefix(r.URL.Path, "/api/v1/inventory/warehouses/")
	parts := strings.Split(path, "/")
	if len(parts) >= 2 && parts[1] == "stocks" {
		warehouseID := parts[0]
		stocks, err := h.stockRepo.ListWarehouseStocks(r.Context(), warehouseID)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		type StockDTO struct {
			ID             string  `json:"id"`
			WarehouseID    string  `json:"warehouse_id"`
			ProductID      string  `json:"product_id"`
			CurrentStock   float64 `json:"current_stock"`
			ReservedStock  float64 `json:"reserved_stock"`
			AvailableStock float64 `json:"available_stock"`
		}

		result := make([]StockDTO, 0, len(stocks))
		for _, s := range stocks {
			activeReserved, _ := h.stockRepo.GetActiveReservedQty(r.Context(), s.ID)
			result = append(result, StockDTO{
				ID:             s.ID,
				WarehouseID:    s.WarehouseID,
				ProductID:      s.ProductID,
				CurrentStock:   s.CurrentStock,
				ReservedStock:  activeReserved,
				AvailableStock: s.AvailableStock(activeReserved),
			})
		}

		writeJSON(w, http.StatusOK, map[string]interface{}{"data": result})
		return
	}

	writeJSON(w, http.StatusNotFound, map[string]string{"error": "endpoint not found"})
}

func (h *InventoryHttpHandler) handleStockRoutes(w http.ResponseWriter, r *http.Request) {
	// Pattern: /api/v1/inventory/stocks/{id}/mutations
	path := strings.TrimPrefix(r.URL.Path, "/api/v1/inventory/stocks/")
	parts := strings.Split(path, "/")
	if len(parts) >= 2 && parts[1] == "mutations" {
		stockID := parts[0]
		mutations, err := h.stockRepo.ListMutations(r.Context(), stockID)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{"data": mutations})
		return
	}

	writeJSON(w, http.StatusNotFound, map[string]string{"error": "endpoint not found"})
}

func (h *InventoryHttpHandler) handleWarehouseNotifications(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	if h.notifService == nil {
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"notifications": []interface{}{},
			"count":         0,
		})
		return
	}

	notifs := h.notifService.GetNotifications(50)
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"notifications": notifs,
		"count":         len(notifs),
	})
}

func (h *InventoryHttpHandler) handleWarehouseEventsStream(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "Streaming unsupported", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("Access-Control-Allow-Origin", "*")

	if h.notifService == nil {
		fmt.Fprintf(w, ": notification service unavailable\n\n")
		flusher.Flush()
		return
	}

	ch, unsub := h.notifService.Subscribe()
	defer unsub()

	// Send initial ping event
	fmt.Fprintf(w, "event: connected\ndata: {\"status\":\"connected\"}\n\n")
	flusher.Flush()

	notify := r.Context().Done()
	for {
		select {
		case <-notify:
			return
		case notif, ok := <-ch:
			if !ok {
				return
			}
			data, err := json.Marshal(notif)
			if err == nil {
				fmt.Fprintf(w, "event: %s\ndata: %s\n\n", notif.EventType, string(data))
				flusher.Flush()
			}
		}
	}
}

func writeJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}
