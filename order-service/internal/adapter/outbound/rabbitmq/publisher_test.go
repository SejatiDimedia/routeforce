package rabbitmq

import (
	"context"
	"os"
	"testing"
	"time"
)

func getRabbitMQURL() string {
	url := os.Getenv("RABBITMQ_URL")
	if url == "" {
		url = "amqp://guest:guest@localhost:5672/"
	}
	return url
}

func TestRabbitMQPublisher_Connect(t *testing.T) {
	url := getRabbitMQURL()
	exchange := "test.routeforce.events"

	pub, err := NewRabbitMQPublisher(url, exchange)
	if err != nil {
		t.Skipf("skipping test: rabbitmq not available (%v)", err)
	}
	defer pub.Close()

	if pub.conn == nil || pub.conn.IsClosed() {
		t.Errorf("expected open connection")
	}
	if pub.ch == nil || pub.ch.IsClosed() {
		t.Errorf("expected open channel")
	}
}

func TestRabbitMQPublisher_Publish(t *testing.T) {
	url := getRabbitMQURL()
	exchange := "test.routeforce.events"

	pub, err := NewRabbitMQPublisher(url, exchange)
	if err != nil {
		t.Skipf("skipping test: rabbitmq not available (%v)", err)
	}
	defer pub.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	payload := []byte(`{"order_id":"ord-test-999","status":"confirmed"}`)
	err = pub.Publish(ctx, exchange, "order.confirmed", payload)
	if err != nil {
		t.Fatalf("failed to publish message: %v", err)
	}
}
