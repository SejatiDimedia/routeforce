package application

import (
	"sync"
	"time"

	"github.com/google/uuid"
	"routeforce/inventory-service/internal/domain"
)

type WarehouseNotificationService struct {
	mu            sync.RWMutex
	notifications []domain.WarehouseNotification
	subscribers   map[string]chan domain.WarehouseNotification
	maxHistory    int
}

func NewWarehouseNotificationService(maxHistory int) *WarehouseNotificationService {
	if maxHistory <= 0 {
		maxHistory = 100
	}
	return &WarehouseNotificationService{
		notifications: make([]domain.WarehouseNotification, 0, maxHistory),
		subscribers:   make(map[string]chan domain.WarehouseNotification),
		maxHistory:    maxHistory,
	}
}

func (s *WarehouseNotificationService) AddNotification(eventType, orderID string, payload map[string]interface{}) domain.WarehouseNotification {
	s.mu.Lock()
	defer s.mu.Unlock()

	notif := domain.WarehouseNotification{
		ID:         uuid.New().String(),
		EventType:  eventType,
		OrderID:    orderID,
		Payload:    payload,
		ReceivedAt: time.Now().UTC(),
	}

	// Append to history, keeping maxHistory items
	if len(s.notifications) >= s.maxHistory {
		s.notifications = s.notifications[1:]
	}
	s.notifications = append(s.notifications, notif)

	// Broadcast to SSE subscribers without blocking
	for _, sub := range s.subscribers {
		select {
		case sub <- notif:
		default:
			// Buffer full or slow subscriber, skip to prevent deadlock
		}
	}

	return notif
}

func (s *WarehouseNotificationService) GetNotifications(limit int) []domain.WarehouseNotification {
	s.mu.RLock()
	defer s.mu.RUnlock()

	if limit <= 0 || limit > len(s.notifications) {
		limit = len(s.notifications)
	}

	result := make([]domain.WarehouseNotification, limit)
	startIdx := len(s.notifications) - limit
	copy(result, s.notifications[startIdx:])

	// Return most recent first
	for i, j := 0, len(result)-1; i < j; i, j = i+1, j-1 {
		result[i], result[j] = result[j], result[i]
	}

	return result
}

func (s *WarehouseNotificationService) Subscribe() (<-chan domain.WarehouseNotification, func()) {
	s.mu.Lock()
	defer s.mu.Unlock()

	subID := uuid.New().String()
	ch := make(chan domain.WarehouseNotification, 20)
	s.subscribers[subID] = ch

	unsubscribe := func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		if c, ok := s.subscribers[subID]; ok {
			delete(s.subscribers, subID)
			close(c)
		}
	}

	return ch, unsubscribe
}
