package rabbitmq

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	amqp "github.com/rabbitmq/amqp091-go"

	"routeforce/order-service/internal/domain"
)

func TestRabbitMQPublisher_ConfirmsRoutedPublications(t *testing.T) {
	url := os.Getenv("RABBITMQ_URL")
	if url == "" {
		url = "amqp://guest:guest@localhost:5672/"
	}
	conn, err := amqp.DialConfig(url, amqp.Config{Dial: amqp.DefaultDial(2 * time.Second)})
	if err != nil {
		if os.Getenv("RABBITMQ_URL") != "" {
			t.Fatalf("configured RabbitMQ broker is unavailable: %v", err)
		}
		t.Skipf("RabbitMQ is not available: %v", err)
	}
	defer conn.Close()

	ch, err := conn.Channel()
	if err != nil {
		t.Fatal(err)
	}
	defer ch.Close()

	exchange := "test.routeforce.confirms." + uuid.NewString()
	if err := ch.ExchangeDeclare(exchange, "topic", true, false, false, false, nil); err != nil {
		t.Fatal(err)
	}
	defer ch.ExchangeDelete(exchange, false, false)

	pub := NewRabbitMQPublisher(url, exchange)
	defer pub.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	// RabbitMQ acknowledges even an unroutable mandatory publish after returning it.
	if err := pub.Publish(ctx, exchange, "order.confirmed", "event-1", []byte("payload")); !errors.Is(err, domain.ErrEventUnroutable) {
		t.Fatalf("expected an unroutable error, got %v", err)
	}

	queue, err := ch.QueueDeclare("", false, true, true, false, nil)
	if err != nil {
		t.Fatal(err)
	}
	if err := ch.QueueBind(queue.Name, "order.confirmed", exchange, false, nil); err != nil {
		t.Fatal(err)
	}
	assertDelivery := func(id string) {
		t.Helper()
		message, found, err := ch.Get(queue.Name, true)
		if err != nil || !found || message.MessageId != id || string(message.Body) != "payload" {
			t.Fatalf("unexpected queued message: found=%t id=%s body=%q error=%v", found, message.MessageId, message.Body, err)
		}
	}

	if err := pub.Publish(ctx, exchange, "order.confirmed", "event-1", []byte("payload")); err != nil {
		t.Fatalf("publish after binding was added: %v", err)
	}
	assertDelivery("event-1")

	// Close the live publishing connection to exercise channel setup after reconnect.
	if err := pub.conn.Close(); err != nil {
		t.Fatal(err)
	}
	if err := pub.Publish(ctx, exchange, "order.confirmed", "event-2", []byte("payload")); err != nil {
		t.Fatalf("publish after reconnect: %v", err)
	}
	assertDelivery("event-2")
}
