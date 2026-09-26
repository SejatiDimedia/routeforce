package application_test

import (
	"testing"
	"time"

	"routeforce/inventory-service/internal/application"
)

func TestWarehouseNotificationService_AddAndGet(t *testing.T) {
	svc := application.NewWarehouseNotificationService(5)

	payload1 := map[string]interface{}{"store_id": "store-1"}
	payload2 := map[string]interface{}{"store_id": "store-2"}

	n1 := svc.AddNotification("order.created", "ord-1", payload1)
	n2 := svc.AddNotification("order.created", "ord-2", payload2)

	if n1.ID == "" || n2.ID == "" {
		t.Errorf("expected non-empty notification ID")
	}

	notifs := svc.GetNotifications(10)
	if len(notifs) != 2 {
		t.Fatalf("expected 2 notifications, got %d", len(notifs))
	}

	// Should be most recent first (n2, then n1)
	if notifs[0].OrderID != "ord-2" {
		t.Errorf("expected most recent notification to be ord-2, got %s", notifs[0].OrderID)
	}
	if notifs[1].OrderID != "ord-1" {
		t.Errorf("expected second notification to be ord-1, got %s", notifs[1].OrderID)
	}
}

func TestWarehouseNotificationService_MaxHistory(t *testing.T) {
	svc := application.NewWarehouseNotificationService(3)

	for i := 1; i <= 5; i++ {
		svc.AddNotification("order.created", "ord-id", map[string]interface{}{"idx": i})
	}

	notifs := svc.GetNotifications(10)
	if len(notifs) != 3 {
		t.Fatalf("expected exactly 3 notifications retained due to maxHistory, got %d", len(notifs))
	}
}

func TestWarehouseNotificationService_SubscribeBroadcast(t *testing.T) {
	svc := application.NewWarehouseNotificationService(10)

	ch, unsub := svc.Subscribe()
	defer unsub()

	payload := map[string]interface{}{"total": 50000.0}
	go func() {
		time.Sleep(10 * time.Millisecond)
		svc.AddNotification("order.created", "ord-stream-1", payload)
	}()

	select {
	case notif, ok := <-ch:
		if !ok {
			t.Fatalf("subscription channel closed unexpectedly")
		}
		if notif.OrderID != "ord-stream-1" {
			t.Errorf("expected ord-stream-1, got %s", notif.OrderID)
		}
	case <-time.After(500 * time.Millisecond):
		t.Fatalf("timed out waiting for notification broadcast")
	}

	// Unsubscribe and verify channel closes
	unsub()
	_, ok := <-ch
	if ok {
		t.Errorf("expected channel to be closed after unsubscribe")
	}
}
