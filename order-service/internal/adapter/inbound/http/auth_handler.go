package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type AuthHandler struct {
	loginUseCase       *application.LoginUseCase
	assignStoreUseCase *application.AssignStoreUseCase
	storeRepo          domain.StoreRepository
}

func NewAuthHandler(
	loginUseCase *application.LoginUseCase,
	assignStoreUseCase *application.AssignStoreUseCase,
	storeRepo domain.StoreRepository,
) *AuthHandler {
	return &AuthHandler{
		loginUseCase:       loginUseCase,
		assignStoreUseCase: assignStoreUseCase,
		storeRepo:          storeRepo,
	}
}

type LoginRequestBody struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// HandleLogin handles POST /api/v1/auth/login
func (h *AuthHandler) HandleLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	var req LoginRequestBody
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload"})
		return
	}

	output, err := h.loginUseCase.Execute(r.Context(), application.LoginInput{
		Email:    req.Email,
		Password: req.Password,
	})
	if err != nil {
		if errors.Is(err, domain.ErrInvalidCredentials) {
			respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid email or password"})
			return
		}
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal server error"})
		return
	}

	respondJSON(w, http.StatusOK, output)
}

// HandleProfile handles GET /api/v1/staff/profile
func (h *AuthHandler) HandleProfile(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	claims, ok := GetClaims(r.Context())
	if !ok || claims == nil {
		respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"staff_id":     claims.StaffID,
		"name":         claims.Name,
		"email":        claims.Email,
		"role":         claims.Role,
		"territory_id": claims.TerritoryID,
	})
}

type AssignStoreRequestBody struct {
	SalesRepID string `json:"sales_rep_id"`
}

// HandleAssignStore handles GET /api/v1/stores and POST /api/v1/stores/{id}/assign
func (h *AuthHandler) HandleAssignStore(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodGet {
		stores, err := h.storeRepo.FindAll(r.Context())
		if err != nil {
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to list stores: " + err.Error()})
			return
		}
		respondJSON(w, http.StatusOK, stores)
		return
	}

	if r.Method != http.MethodPost {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	// Extract store_id from path: /api/v1/stores/{id}/assign
	path := strings.TrimPrefix(r.URL.Path, "/api/v1/stores/")
	parts := strings.Split(path, "/")
	if len(parts) < 2 || parts[1] != "assign" || parts[0] == "" {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid URL format, expected /api/v1/stores/{store_id}/assign"})
		return
	}
	storeID := parts[0]

	var req AssignStoreRequestBody
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload"})
		return
	}

	output, err := h.assignStoreUseCase.Execute(r.Context(), application.AssignStoreInput{
		StoreID:    storeID,
		SalesRepID: req.SalesRepID,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrStoreNotFound), errors.Is(err, domain.ErrStaffNotFound):
			respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrInvalidStaffRole), errors.Is(err, domain.ErrTerritoryMismatch):
			respondJSON(w, http.StatusUnprocessableEntity, map[string]string{"error": err.Error()})
		default:
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		}
		return
	}

	respondJSON(w, http.StatusOK, output)
}

// HandleRoutesToday handles GET /api/v1/routes/today (for sales_rep)
func (h *AuthHandler) HandleRoutesToday(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	claims, ok := GetClaims(r.Context())
	if !ok || claims == nil {
		respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	stores, err := h.storeRepo.FindBySalesRepID(r.Context(), claims.StaffID)
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to query route stores"})
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"sales_rep_id": claims.StaffID,
		"stores_count": len(stores),
		"stores":       stores,
	})
}
