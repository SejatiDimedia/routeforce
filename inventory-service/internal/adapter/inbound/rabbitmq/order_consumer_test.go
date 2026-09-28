package rabbitmq

import (
	"context"
	"os"
	"sync"
	"testing"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
	"routeforce/inventory-service/internal/application"
)

func getRabbitMQURL() string {
	url := os.Getenv("RABBITMQ_URL")
	if url == "" {
		url = "amqp://guest:guest@localhost:5672/"
	}
	return url
}

func TestOrderConsumer_ConsumeMessage(t *testing.T) {
	url := getRabbitMQURL()
	exchange := "test.routeforce.consumer.events"
	queue := "test.warehouse.consumer.queue"
	routingKey := "order.confirmed"

	// 1. Setup notification service to catch received notifications
	notifService := application.NewWarehouseNotificationService(50)

	// Check connectivity first; skip test if rabbitmq is not available
	testConn, err := amqp.Dial(url)
	if err != nil {
		t.Skipf("skipping rabbitmq integration test: broker unreachable at %s (%v)", url, err)
		return
	}
	testConn.Close()

	consumer := NewOrderConsumer(
		url,
		exchange,
		queue,
		[]string{routingKey},
		notifService,
	)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		consumer.Start(ctx)
	}()

	// Wait 200ms for consumer to bind queue and start listening
	time.Sleep(200 * time.Millisecond)

	// 2. Publish a test message directly to exchange
	conn, err := amqp.Dial(url)
	if err != nil {
		t.Fatalf("failed to dial rabbitmq: %v", err)
	}
	defer conn.Close()

	ch, err := conn.Channel()
	if err != nil {
		t.Fatalf("failed to open channel: %v", err)
	}
	defer ch.Close()

	payload := []byte(`{"order_id":"ord-consumer-test-123","status":"confirmed"}`)
	err = ch.PublishWithContext(
		ctx,
		exchange,
		routingKey,
		false,
		false,
		amqp.Publishing{
			ContentType:  "application/json",
			DeliveryMode: amqp.Persistent,
			Timestamp:    time.Now().UTC(),
			Body:         payload,
		},
	)
	if err != nil {
		t.Fatalf("failed to publish test message: %v", err)
	}

	// 3. Wait up to 3 seconds for consumer to receive and process
	var received bool
	for i := 0; i < 30; i++ {
		notifs := notifService.GetNotifications(10)
		for _, n := range notifs {
			if n.OrderID == "ord-consumer-test-123" {
				received = true
				break
			}
		}
		if received {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}

	cancel()
	wg.Wait()

	if !received {
		t.Fatalf("consumer did not receive message within timeout")
	}
}
