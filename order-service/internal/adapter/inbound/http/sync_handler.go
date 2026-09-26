package http

import (
	"encoding/json"
	"errors"
	"net/http"

	"routeforce/order-service/internal/application"
)

type SyncHandler struct {
	syncBatchUseCase *application.SyncBatchUseCase
}

func NewSyncHandler(syncBatchUseCase *application.SyncBatchUseCase) *SyncHandler {
	return &SyncHandler{
		syncBatchUseCase: syncBatchUseCase,
	}
}

func (h *SyncHandler) HandleSyncBatch(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	claims, ok := GetClaims(r.Context())
	if !ok || claims == nil {
		respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	var input application.SyncBatchInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid request body: " + err.Error()})
		return
	}

	input.SalesRepID = claims.StaffID

	output, err := h.syncBatchUseCase.Execute(r.Context(), input)
	if err != nil {
		if errors.Is(err, application.ErrEmptyDeviceID) {
			respondJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal sync error: " + err.Error()})
		return
	}

	statusCode := http.StatusOK
	if output.HasConflicts {
		statusCode = http.StatusMultiStatus // 207 Multi-Status
	}

	respondJSON(w, statusCode, output)
}
