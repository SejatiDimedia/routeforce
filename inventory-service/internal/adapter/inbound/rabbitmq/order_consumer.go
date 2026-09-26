package rabbitmq

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
	"routeforce/inventory-service/internal/application"
)

type OrderConsumer struct {
	url           string
	exchange      string
	queueName     string
	bindingKeys   []string
	notifService  *application.WarehouseNotificationService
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

	// 2. Declare durable queue
	q, err := ch.QueueDeclare(
		c.queueName,
		true,  // durable
		false, // delete when unused
		false, // exclusive
		false, // no-wait
		nil,   // arguments
	)
	if err != nil {
		return fmt.Errorf("declare queue failed: %w", err)
	}

	// 3. Bind queue to exchange with binding keys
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

	// Set QoS prefetch to 10
	if err := ch.Qos(10, 0, false); err != nil {
		return fmt.Errorf("set qos failed: %w", err)
	}

	msgs, err := ch.ConsumeWithContext(
		ctx,
		q.Name,
		"",    // consumer tag (auto-generated)
		false, // auto-ack (false = explicit ack)
		false, // exclusive
		false, // no-local
		false, // no-wait
		nil,
	)
	if err != nil {
		return fmt.Errorf("start consume failed: %w", err)
	}

	log.Printf("[OrderConsumer] Listening for order events on queue '%s' (keys: %v)", q.Name, c.bindingKeys)

	for {
		select {
		case <-ctx.Done():
			return nil
		case msg, ok := <-msgs:
			if !ok {
				return fmt.Errorf("message channel closed")
			}

			c.handleMessage(msg)
		}
	}
}

func (c *OrderConsumer) handleMessage(msg amqp.Delivery) {
	defer func() {
		// Acknowledge the message
		_ = msg.Ack(false)
	}()

	var payload map[string]interface{}
	if err := json.Unmarshal(msg.Body, &payload); err != nil {
		log.Printf("[OrderConsumer] Error decoding JSON payload: %v", err)
		return
	}

	orderID, _ := payload["order_id"].(string)
	eventType := msg.RoutingKey

	log.Printf("[OrderConsumer] Received event '%s' for Order ID: %s", eventType, orderID)

	if c.notifService != nil {
		c.notifService.AddNotification(eventType, orderID, payload)
	}
}
