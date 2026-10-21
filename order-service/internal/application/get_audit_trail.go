package application

import (
	"context"

	"routeforce/order-service/internal/domain"
)

type GetOrderAuditTrailUseCase struct {
	auditTrailRepo domain.AuditTrailRepository
}

func NewGetOrderAuditTrailUseCase(auditTrailRepo domain.AuditTrailRepository) *GetOrderAuditTrailUseCase {
	return &GetOrderAuditTrailUseCase{
		auditTrailRepo: auditTrailRepo,
	}
}

func (uc *GetOrderAuditTrailUseCase) Execute(ctx context.Context, orderID string) ([]domain.AuditTrailEntry, error) {
	if uc.auditTrailRepo == nil {
		return []domain.AuditTrailEntry{}, nil
	}
	return uc.auditTrailRepo.FindByOrderID(ctx, orderID)
}
