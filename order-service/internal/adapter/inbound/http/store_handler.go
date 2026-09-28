package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type StoreHandler struct {
	createStoreUseCase     *application.CreateStoreUseCase
	updateStoreUseCase     *application.UpdateStoreUseCase
	assignStoreUseCase     *application.AssignStoreUseCase
	deleteStoreUseCase     *application.DeleteStoreUseCase
	createTerritoryUseCase *application.CreateTerritoryUseCase
	updateTerritoryUseCase *application.UpdateTerritoryUseCase
	deleteTerritoryUseCase *application.DeleteTerritoryUseCase
	listTerritoriesUseCase *application.ListTerritoriesUseCase
	storeRepo              domain.StoreRepository
	territoryRepo          domain.TerritoryRepository
	staffRepo              domain.StaffRepository
}

func NewStoreHandler(
	createStoreUseCase *application.CreateStoreUseCase,
	updateStoreUseCase *application.UpdateStoreUseCase,
	assignStoreUseCase *application.AssignStoreUseCase,
	deleteStoreUseCase *application.DeleteStoreUseCase,
	storeRepo domain.StoreRepository,
	territoryRepo domain.TerritoryRepository,
	staffRepo domain.StaffRepository,
) *StoreHandler {
	return &StoreHandler{
		createStoreUseCase: createStoreUseCase,
		updateStoreUseCase: updateStoreUseCase,
		assignStoreUseCase: assignStoreUseCase,
		deleteStoreUseCase: deleteStoreUseCase,
		storeRepo:          storeRepo,
		territoryRepo:      territoryRepo,
		staffRepo:          staffRepo,
	}
}

func (h *StoreHandler) WithTerritoryUseCases(
	createUC *application.CreateTerritoryUseCase,
	updateUC *application.UpdateTerritoryUseCase,
	deleteUC *application.DeleteTerritoryUseCase,
	listUC *application.ListTerritoriesUseCase,
) *StoreHandler {
	h.createTerritoryUseCase = createUC
	h.updateTerritoryUseCase = updateUC
	h.deleteTerritoryUseCase = deleteUC
	h.listTerritoriesUseCase = listUC
	return h
}

type CreateStoreRequestBody struct {
	Name               string   `json:"name"`
	Address            string   `json:"address"`
	TerritoryID        string   `json:"territory_id"`
	Latitude           float64  `json:"latitude"`
	Longitude          float64  `json:"longitude"`
	CreditLimit        float64  `json:"credit_limit"`
	AssignedSalesRepID *string  `json:"assigned_sales_rep_id,omitempty"`
}

type UpdateStoreRequestBody struct {
	Name               *string  `json:"name,omitempty"`
	Address            *string  `json:"address,omitempty"`
	TerritoryID        *string  `json:"territory_id,omitempty"`
	Latitude           *float64 `json:"latitude,omitempty"`
	Longitude          *float64 `json:"longitude,omitempty"`
	CreditLimit        *float64 `json:"credit_limit,omitempty"`
	AssignedSalesRepID *string  `json:"assigned_sales_rep_id,omitempty"`
}

// HandleStores handles:
// - GET  /api/v1/stores           -> List all stores
// - POST /api/v1/stores           -> Create a new store
// - GET  /api/v1/stores/{id}      -> Get store by ID
// - PUT  /api/v1/stores/{id}      -> Update store details and credit limit
// - POST /api/v1/stores/{id}/assign -> Assign sales rep (backward-compatible)
func (h *StoreHandler) HandleStores(w http.ResponseWriter, r *http.Request) {
	path := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/v1/stores"), "/")

	if path == "" {
		switch r.Method {
		case http.MethodGet:
			stores, err := h.storeRepo.FindAll(r.Context())
			if err != nil {
				respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to list stores: " + err.Error()})
				return
			}
			respondJSON(w, http.StatusOK, stores)
			return

		case http.MethodPost:
			var req CreateStoreRequestBody
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
				respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload: " + err.Error()})
				return
			}

			store, err := h.createStoreUseCase.Execute(r.Context(), application.CreateStoreInput{
				Name:               req.Name,
				Address:            req.Address,
				TerritoryID:        req.TerritoryID,
				Latitude:           req.Latitude,
				Longitude:          req.Longitude,
				CreditLimit:        req.CreditLimit,
				AssignedSalesRepID: req.AssignedSalesRepID,
			})
			if err != nil {
				switch {
				case errors.Is(err, domain.ErrEmptyStoreName), errors.Is(err, domain.ErrEmptyStoreAddress):
					respondJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
				case errors.Is(err, domain.ErrTerritoryNotFound), errors.Is(err, domain.ErrStaffNotFound):
					respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
				case errors.Is(err, domain.ErrInvalidStaffRole), errors.Is(err, domain.ErrTerritoryMismatch):
					respondJSON(w, http.StatusUnprocessableEntity, map[string]string{"error": err.Error()})
				default:
					respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
				}
				return
			}

			respondJSON(w, http.StatusCreated, store)
			return

		default:
			respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}
	}

	parts := strings.Split(path, "/")
	storeID := parts[0]

	// POST /api/v1/stores/{id}/assign
	if len(parts) >= 2 && parts[1] == "assign" {
		if r.Method != http.MethodPost {
			respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}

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
		return
	}

	// Operations on /api/v1/stores/{id}
	switch r.Method {
	case http.MethodGet:
		store, err := h.storeRepo.FindByID(r.Context(), storeID)
		if err != nil {
			if errors.Is(err, domain.ErrStoreNotFound) {
				respondJSON(w, http.StatusNotFound, map[string]string{"error": "store not found"})
				return
			}
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		respondJSON(w, http.StatusOK, store)
		return

	case http.MethodPut:
		var req UpdateStoreRequestBody
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload: " + err.Error()})
			return
		}

		updatedStore, err := h.updateStoreUseCase.Execute(r.Context(), application.UpdateStoreInput{
			StoreID:            storeID,
			Name:               req.Name,
			Address:            req.Address,
			TerritoryID:        req.TerritoryID,
			Latitude:           req.Latitude,
			Longitude:          req.Longitude,
			CreditLimit:        req.CreditLimit,
			AssignedSalesRepID: req.AssignedSalesRepID,
		})
		if err != nil {
			switch {
			case errors.Is(err, domain.ErrStoreNotFound), errors.Is(err, domain.ErrStaffNotFound), errors.Is(err, domain.ErrTerritoryNotFound):
				respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
			case errors.Is(err, domain.ErrInvalidStaffRole), errors.Is(err, domain.ErrTerritoryMismatch):
				respondJSON(w, http.StatusUnprocessableEntity, map[string]string{"error": err.Error()})
			default:
				respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			}
			return
		}

		respondJSON(w, http.StatusOK, updatedStore)
		return

	case http.MethodDelete:
		out, err := h.deleteStoreUseCase.Execute(r.Context(), application.DeleteStoreInput{
			StoreID: storeID,
		})
		if err != nil {
			if errors.Is(err, domain.ErrStoreNotFound) {
				respondJSON(w, http.StatusNotFound, map[string]string{"error": "store not found"})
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

type TerritoryRequestBody struct {
	Name string `json:"name"`
}

// HandleTerritories handles:
// - GET    /api/v1/territories (?stats=true)
// - POST   /api/v1/territories
// - PUT    /api/v1/territories/{id}
// - DELETE /api/v1/territories/{id}
func (h *StoreHandler) HandleTerritories(w http.ResponseWriter, r *http.Request) {
	path := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/v1/territories"), "/")

	if path == "" {
		switch r.Method {
		case http.MethodGet:
			statsParam := r.URL.Query().Get("stats")
			if statsParam == "true" && h.listTerritoriesUseCase != nil {
				territoriesWithStats, err := h.listTerritoriesUseCase.ListWithStats(r.Context())
				if err != nil {
					respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to list territories with stats: " + err.Error()})
					return
				}
				respondJSON(w, http.StatusOK, territoriesWithStats)
				return
			}

			if h.listTerritoriesUseCase != nil {
				territories, err := h.listTerritoriesUseCase.ListAll(r.Context())
				if err != nil {
					respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to list territories: " + err.Error()})
					return
				}
				respondJSON(w, http.StatusOK, territories)
				return
			}

			// Fallback directly to repo
			territories, err := h.territoryRepo.FindAll(r.Context())
			if err != nil {
				respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to list territories: " + err.Error()})
				return
			}
			respondJSON(w, http.StatusOK, territories)
			return

		case http.MethodPost:
			if h.createTerritoryUseCase == nil {
				respondJSON(w, http.StatusNotImplemented, map[string]string{"error": "territory creation not configured"})
				return
			}

			var req TerritoryRequestBody
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
				respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload: " + err.Error()})
				return
			}

			territory, err := h.createTerritoryUseCase.Execute(r.Context(), req.Name)
			if err != nil {
				switch {
				case errors.Is(err, domain.ErrEmptyTerritoryName):
					respondJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
				case errors.Is(err, domain.ErrDuplicateTerritoryName):
					respondJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
				default:
					respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
				}
				return
			}

			respondJSON(w, http.StatusCreated, territory)
			return

		default:
			respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
			return
		}
	}

	// Path operations: /api/v1/territories/{id}
	parts := strings.Split(path, "/")
	territoryID := parts[0]

	switch r.Method {
	case http.MethodPut:
		if h.updateTerritoryUseCase == nil {
			respondJSON(w, http.StatusNotImplemented, map[string]string{"error": "territory update not configured"})
			return
		}

		var req TerritoryRequestBody
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload: " + err.Error()})
			return
		}

		updatedTerritory, err := h.updateTerritoryUseCase.Execute(r.Context(), territoryID, req.Name)
		if err != nil {
			switch {
			case errors.Is(err, domain.ErrEmptyTerritoryName):
				respondJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			case errors.Is(err, domain.ErrTerritoryNotFound):
				respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
			case errors.Is(err, domain.ErrDuplicateTerritoryName):
				respondJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
			default:
				respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			}
			return
		}

		respondJSON(w, http.StatusOK, updatedTerritory)
		return

	case http.MethodDelete:
		if h.deleteTerritoryUseCase == nil {
			respondJSON(w, http.StatusNotImplemented, map[string]string{"error": "territory deletion not configured"})
			return
		}

		err := h.deleteTerritoryUseCase.Execute(r.Context(), territoryID)
		if err != nil {
			switch {
			case errors.Is(err, domain.ErrTerritoryNotFound):
				respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
			case errors.Is(err, domain.ErrTerritoryInUse) || strings.Contains(err.Error(), "cannot delete territory"):
				respondJSON(w, http.StatusUnprocessableEntity, map[string]string{"error": err.Error()})
			default:
				respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			}
			return
		}

		respondJSON(w, http.StatusOK, map[string]string{
			"status": "deleted",
			"id":     territoryID,
		})
		return

	default:
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}
}

type StaffDTO struct {
	ID          string           `json:"id"`
	TerritoryID *string          `json:"territory_id,omitempty"`
	Name        string           `json:"name"`
	Email       string           `json:"email"`
	Role        domain.StaffRole `json:"role"`
}

// HandleStaff handles GET /api/v1/staff (optionally ?role=sales_rep)
func (h *StoreHandler) HandleStaff(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	roleParam := r.URL.Query().Get("role")
	var (
		staffList []*domain.Staff
		err       error
	)

	if roleParam != "" {
		staffList, err = h.staffRepo.FindByRole(r.Context(), domain.StaffRole(roleParam))
	} else {
		staffList, err = h.staffRepo.FindAll(r.Context())
	}

	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to list staff: " + err.Error()})
		return
	}

	dtos := make([]StaffDTO, len(staffList))
	for i, s := range staffList {
		dtos[i] = StaffDTO{
			ID:          s.ID,
			TerritoryID: s.TerritoryID,
			Name:        s.Name,
			Email:       s.Email,
			Role:        s.Role,
		}
	}

	respondJSON(w, http.StatusOK, dtos)
}
