package http

import (
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"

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

// HandleTerritoryReports handles GET /api/v1/reports/territory?period=...&territory_id=...
func (h *ReportHandler) HandleTerritoryReports(c *fiber.Ctx) error {
	period := strings.TrimSpace(c.Query("period"))
	if period == "" || period == "this_month" {
		period = time.Now().UTC().Format("2006-01")
	} else if period == "last_month" {
		period = time.Now().UTC().AddDate(0, -1, 0).Format("2006-01")
	}

	var territoryIDPtr *string
	if terrID := strings.TrimSpace(c.Query("territory_id")); terrID != "" {
		territoryIDPtr = &terrID
	}

	reports, err := h.getReportUC.Execute(c.UserContext(), application.GetTerritoryReportInput{
		TerritoryID: territoryIDPtr,
		Period:      period,
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to fetch territory reports: " + err.Error(),
		})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"period":  period,
		"reports": reports,
	})
}
