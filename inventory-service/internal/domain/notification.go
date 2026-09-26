package domain

import (
	"time"
)

type WarehouseNotification struct {
	ID         string                 `json:"id"`
	EventType  string                 `json:"event_type"`
	OrderID    string                 `json:"order_id"`
	Payload    map[string]interface{} `json:"payload"`
	ReceivedAt time.Time              `json:"received_at"`
}
