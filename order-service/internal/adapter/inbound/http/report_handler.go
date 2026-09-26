package http

import (
	"net/http"
	"strings"
	"time"

	"routeforce/order-service/internal/application"
)

type ReportHandler struct {
	getReportUC      *application.GetTerritoryReportUseCase
	generateReportUC *application.GenerateTerritoryReportUseCase
}

func NewReportHandler(
	getReportUC *application.GetTerritoryReportUseCase,
	generateReportUC *application.GenerateTerritoryReportUseCase,
) *ReportHandler {
	return &ReportHandler{
		getReportUC:      getReportUC,
		generateReportUC: generateReportUC,
	}
}

func (h *ReportHandler) HandleTerritoryReports(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	query := r.URL.Query()
	period := strings.TrimSpace(query.Get("period"))
	if period == "" || period == "this_month" {
		period = time.Now().UTC().Format("2006-01")
	} else if period == "last_month" {
		period = time.Now().UTC().AddDate(0, -1, 0).Format("2006-01")
	}

	var territoryIDPtr *string
	if terrID := strings.TrimSpace(query.Get("territory_id")); terrID != "" {
		territoryIDPtr = &terrID
	}

	reports, err := h.getReportUC.Execute(r.Context(), application.GetTerritoryReportInput{
		TerritoryID: territoryIDPtr,
		Period:      period,
	})
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to fetch territory reports: " + err.Error()})
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"period":  period,
		"reports": reports,
	})
}
