package rabbitmq

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"routeforce/inventory-service/internal/application"

	amqp "github.com/rabbitmq/amqp091-go"
)

type OrderConsumer struct {
	url          string
	exchange     string
	queueName    string
	bindingKeys  []string
	notifService *application.WarehouseNotificationService
}

func NewOrderConsumer(
	url, exchange, queueName string,
	bindingKeys []string,
	notifService *application.WarehouseNotificationService,
) *OrderConsumer {
	if exchange == "" {
		exchange = "routeforce.events"
	}
	if queueName == "" {
		queueName = "warehouse.order.notifications"
	}
	if len(bindingKeys) == 0 {
		bindingKeys = []string{"order.created", "order.confirmed", "order.cancelled"}
	}

	return &OrderConsumer{
		url:          url,
		exchange:     exchange,
		queueName:    queueName,
		bindingKeys:  bindingKeys,
		notifService: notifService,
	}
}

// Start begins the consumer loop, reconnecting if disconnected, until ctx is cancelled.
func (c *OrderConsumer) Start(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			log.Println("[OrderConsumer] Context cancelled, stopping consumer...")
			return
		default:
		}

		err := c.consumeLoop(ctx)
		if err != nil {
			log.Printf("[OrderConsumer] Connection/Consumer error: %v. Retrying in 3 seconds...", err)
			select {
			case <-ctx.Done():
				return
			case <-time.After(3 * time.Second):
			}
		}
	}
}

// consumeLoop mengatur antrian RabbitMQ dan mendengarkan pesan masuk
// Tugas Anda:
// 1. Declare Queue durable: ch.QueueDeclare(c.queueName, true, false, false, false, nil)
// 2. Bind Queue ke Exchange untuk setiap binding key: ch.QueueBind(q.Name, key, c.exchange, false, nil)
// 3. Set QoS prefetch (10): ch.Qos(10, 0, false)
// 4. Mulai konsumsi pesan: msgs, err := ch.ConsumeWithContext(ctx, q.Name, "", false, false, false, false, nil)
// 5. Loop channel msgs dan panggil c.handleMessage(msg)
func (c *OrderConsumer) consumeLoop(ctx context.Context) error {
	conn, err := amqp.Dial(c.url)
	if err != nil {
		return fmt.Errorf("dial rabbitmq failed: %w", err)
	}
	defer conn.Close()

	ch, err := conn.Channel()
	if err != nil {
		return fmt.Errorf("open channel failed: %w", err)
	}
	defer ch.Close()

	// 1. Declare topic exchange
	err = ch.ExchangeDeclare(
		c.exchange,
		"topic",
		true,
		false,
		false,
		false,
		nil,
	)
	if err != nil {
		return fmt.Errorf("declare exchange failed: %w", err)
	}

	q, err := ch.QueueDeclare(
		c.queueName,
		true,
		false,
		false,
		false,
		nil,
	)

	if err != nil {
		return fmt.Errorf("declare queue failed: %w", err)
	}

	for _, key := range c.bindingKeys {
		err = ch.QueueBind(
			q.Name,
			key,
			c.exchange,
			false,
			nil,
		)

		if err != nil {
			return fmt.Errorf("bind queue %s to %s with key %s failed: %w", q.Name, c.exchange, key, err)
		}
	}

	if err := ch.Qos(10, 0, false); err != nil {
		return fmt.Errorf("set qos failed: %w", err)
	}

	msgs, err := ch.ConsumeWithContext(
		ctx,
		q.Name,
		"",
		false,
		false,
		false,
		false,
		nil,
	)

	if err != nil {
		return fmt.Errorf("start consume failed: %w", err)
	}

	for {
		select {
		case <-ctx.Done():
			return nil

		case msg, ok := <-msgs:
			if !ok {
				return fmt.Errorf("channel closed")
			}
			c.handleMessage(msg)
		}
	}
}

// handleMessage mengekstrak payload event dan memberikan konfirmasi (ACK) ke RabbitMQ
// Tugas Anda:
// 1. Pastikan selalu mengirim ACK dengan defer msg.Ack(false)
// 2. Parse JSON payload: json.Unmarshal(msg.Body, &payload)
// 3. Ambil orderID dan eventType (msg.RoutingKey)
// 4. Teruskan ke c.notifService.AddNotification(eventType, orderID, payload)
func (c *OrderConsumer) handleMessage(msg amqp.Delivery) {
	// A. Kirim konfirmasi (ACK) ke RabbitMQ agar pesan dihapus dari antrian
	defer func() {
		_ = msg.Ack(false)
	}()

	// B. Unmarshal isi payload JSON
	var payload map[string]interface{}
	if err := json.Unmarshal(msg.Body, &payload); err != nil {
		log.Printf("[OrderConsumer] Error decoding JSON payload: %v", err)
		return
	}

	// C. Ekstrak data dan teruskan ke notification service / database
	orderID, _ := payload["order_id"].(string)
	eventType := msg.RoutingKey

	log.Printf("[OrderConsumer] Received event '%s' for Order ID: %s", eventType, orderID)

	if c.notifService != nil {
		c.notifService.AddNotification(eventType, orderID, payload)
	}
}
