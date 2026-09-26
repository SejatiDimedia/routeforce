package http

import (
	"net/http"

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

func (h *CatalogHandler) HandleGetCatalog(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	catalog, err := h.getCatalogUC.Execute(r.Context())
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to retrieve product catalog: " + err.Error()})
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"data": catalog,
	})
}
