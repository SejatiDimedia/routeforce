package http

import (
	"net/http"
	"strconv"
	"strings"
	"time"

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
func (h *RouteHandler) HandleTracking(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	salesRepID := strings.TrimSpace(r.URL.Query().Get("sales_rep_id"))
	if salesRepID == "" {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "sales_rep_id query parameter is required"})
		return
	}

	dateStr := strings.TrimSpace(r.URL.Query().Get("date"))
	targetDate := time.Now().UTC()
	if dateStr != "" {
		parsed, err := time.Parse("2006-01-02", dateStr)
		if err != nil {
			respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid date format, expected YYYY-MM-DD"})
			return
		}
		targetDate = parsed
	}

	threshold := 100.0 // Default 100 meters
	if thStr := strings.TrimSpace(r.URL.Query().Get("threshold")); thStr != "" {
		if val, err := strconv.ParseFloat(thStr, 64); err == nil && val > 0 {
			threshold = val
		}
	}

	result, err := h.trackingUseCase.Execute(r.Context(), salesRepID, targetDate, threshold)
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	respondJSON(w, http.StatusOK, result)
}
