package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type CheckinRequestBody struct {
	ID              string    `json:"id,omitempty"`
	StoreID         string    `json:"store_id"`
	CheckinAtClient time.Time `json:"checkin_at_client"`
	CheckinLat      float64   `json:"checkin_lat"`
	CheckinLng      float64   `json:"checkin_lng"`
}

type CheckoutRequestBody struct {
	CheckoutAtClient time.Time `json:"checkout_at_client"`
}

// VisitHandler handles HTTP requests related to visits and check-ins.
type VisitHandler struct {
	checkinUseCase  *application.CheckinVisitUseCase
	checkoutUseCase *application.CheckoutVisitUseCase
	getVisitsUseCase *application.GetVisitsUseCase
}

// NewVisitHandler creates a new instance of VisitHandler.
func NewVisitHandler(
	checkinUseCase *application.CheckinVisitUseCase,
	checkoutUseCase *application.CheckoutVisitUseCase,
	getVisitsUseCase *application.GetVisitsUseCase,
) *VisitHandler {
	return &VisitHandler{
		checkinUseCase:   checkinUseCase,
		checkoutUseCase:  checkoutUseCase,
		getVisitsUseCase: getVisitsUseCase,
	}
}

// HandleCheckin handles POST /api/v1/visits/checkin
func (h *VisitHandler) HandleCheckin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	claims, ok := GetClaims(r.Context())
	if !ok || claims == nil {
		respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	var req CheckinRequestBody
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload"})
		return
	}

	output, err := h.checkinUseCase.Execute(r.Context(), application.CheckinVisitInput{
		VisitID:         req.ID,
		StoreID:         req.StoreID,
		SalesRepID:      claims.StaffID,
		CheckinAtClient: req.CheckinAtClient,
		CheckinLat:      req.CheckinLat,
		CheckinLng:      req.CheckinLng,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrInvalidCoordinates), errors.Is(err, domain.ErrEmptyVisitStoreID), errors.Is(err, domain.ErrInvalidCheckinTime):
			respondJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		case strings.Contains(err.Error(), "store not found"):
			respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
		default:
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		}
		return
	}

	respondJSON(w, http.StatusCreated, output)
}

// HandleGetTodayVisits handles GET /api/v1/visits/today
func (h *VisitHandler) HandleGetTodayVisits(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	claims, ok := GetClaims(r.Context())
	if !ok || claims == nil {
		respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	visits, err := h.getVisitsUseCase.GetTodayVisits(r.Context(), claims.StaffID)
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	respondJSON(w, http.StatusOK, visits)
}

// HandleVisitRoute handles parameterized sub-routes under /api/v1/visits/{id} and /api/v1/visits/{id}/checkout
func (h *VisitHandler) HandleVisitRoute(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimPrefix(r.URL.Path, "/api/v1/visits/")
	parts := strings.Split(strings.Trim(path, "/"), "/")

	if len(parts) == 2 && parts[1] == "checkout" {
		// POST /api/v1/visits/{id}/checkout
		h.handleCheckout(w, r, parts[0])
		return
	}

	if len(parts) == 1 && parts[0] != "" {
		// GET /api/v1/visits/{id}
		h.handleGetByID(w, r, parts[0])
		return
	}

	respondJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
}

func (h *VisitHandler) handleCheckout(w http.ResponseWriter, r *http.Request, visitID string) {
	if r.Method != http.MethodPost {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	claims, ok := GetClaims(r.Context())
	if !ok || claims == nil {
		respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	// RBAC check: only sales_rep can check out their visits
	if claims.Role != domain.RoleSalesRep {
		respondJSON(w, http.StatusForbidden, map[string]string{"error": "only sales_rep can check out visits"})
		return
	}

	var req CheckoutRequestBody
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload"})
		return
	}

	output, err := h.checkoutUseCase.Execute(r.Context(), application.CheckoutVisitInput{
		VisitID:          visitID,
		SalesRepID:       claims.StaffID,
		CheckoutAtClient: req.CheckoutAtClient,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrVisitNotFound):
			respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrUnauthorizedVisitAccess):
			respondJSON(w, http.StatusForbidden, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrInvalidCheckoutTime):
			respondJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrVisitAlreadyCheckedOut):
			respondJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
		default:
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		}
		return
	}

	respondJSON(w, http.StatusOK, output)
}

func (h *VisitHandler) handleGetByID(w http.ResponseWriter, r *http.Request, visitID string) {
	if r.Method != http.MethodGet {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	claims, ok := GetClaims(r.Context())
	if !ok || claims == nil {
		respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	visit, err := h.getVisitsUseCase.GetByID(r.Context(), visitID)
	if err != nil {
		if errors.Is(err, domain.ErrVisitNotFound) {
			respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
			return
		}
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	// If user is sales rep, ensure it's their visit (supervisors and owner can view any visit)
	if claims.Role == domain.RoleSalesRep && visit.SalesRepID != claims.StaffID {
		respondJSON(w, http.StatusForbidden, map[string]string{"error": "forbidden: cannot view other sales rep's visit"})
		return
	}

	respondJSON(w, http.StatusOK, visit)
}
