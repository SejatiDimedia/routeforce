package rabbitmq

import (
	"context"
	"fmt"
	"log"
	"sync"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

type RabbitMQPublisher struct {
	url      string
	conn     *amqp.Connection
	ch       *amqp.Channel
	mu       sync.Mutex
	exchange string
}

func NewRabbitMQPublisher(url, exchange string) (*RabbitMQPublisher, error) {
	if exchange == "" {
		exchange = "routeforce.events"
	}

	p := &RabbitMQPublisher{
		url:      url,
		exchange: exchange,
	}

	if err := p.connect(); err != nil {
		return nil, err
	}

	return p, nil
}

// connect menginisialisasi koneksi AMQP dan mendeklarasikan Exchange
// Tugas Anda:
//  1. Dial koneksi ke RabbitMQ: conn, err := amqp.Dial(p.url)
//  2. Buka Channel virtual: ch, err := conn.Channel()
//  3. Deklarasikan Exchange tipe "topic" yang durable:
//     ch.ExchangeDeclare(p.exchange, "topic", true, false, false, false, nil)
//  4. Simpan ke struct: p.conn = conn, p.ch = ch
func (p *RabbitMQPublisher) connect() error {
	p.mu.Lock()
	defer p.mu.Unlock()

	conn, err := amqp.Dial(p.url)
	if err != nil {
		return fmt.Errorf("failed to connect to rabbitmq at %s: %w", p.url, err)
	}

	ch, err := conn.Channel()
	if err != nil {
		_ = conn.Close()
		return fmt.Errorf("failed to open rabbitMQ channel: %w", err)
	}

	err = ch.ExchangeDeclare(
		p.exchange,
		"topic",
		true,
		false,
		false,
		false,
		nil,
	)

	if err != nil {
		_ = ch.Close()
		_ = conn.Close()
		return fmt.Errorf("failed to declare exchange %s : %w", p.exchange, err)
	}

	p.conn = conn
	p.ch = ch

	return nil
}

func (p *RabbitMQPublisher) ensureChannel() (*amqp.Channel, error) {
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.conn == nil || p.conn.IsClosed() || p.ch == nil || p.ch.IsClosed() {
		log.Println("[RabbitMQPublisher] Connection or channel closed, reconnecting...")
		conn, err := amqp.Dial(p.url)
		if err != nil {
			return nil, fmt.Errorf("reconnect dial failed: %w", err)
		}
		ch, err := conn.Channel()
		if err != nil {
			_ = conn.Close()
			return nil, fmt.Errorf("reconnect channel failed: %w", err)
		}
		err = ch.ExchangeDeclare(
			p.exchange,
			"topic",
			true,
			false,
			false,
			false,
			nil,
		)
		if err != nil {
			_ = ch.Close()
			_ = conn.Close()
			return nil, fmt.Errorf("reconnect exchange declare failed: %w", err)
		}
		p.conn = conn
		p.ch = ch
	}

	return p.ch, nil
}

// Publish mengirim pesan event ke Exchange dengan Routing Key tertentu
// Tugas Anda:
// 1. Dapatkan channel yang sehat: ch, err := p.ensureChannel()
// 2. Siapkan struct amqp.Publishing:
//   - ContentType: "application/json"
//   - DeliveryMode: amqp.Persistent (agar pesan tidak hilang jika broker restart)
//   - Timestamp: time.Now().UTC()
//   - Body: payload
//
// 3. Panggil ch.PublishWithContext(ctx, exchange, routingKey, false, false, msg)
func (p *RabbitMQPublisher) Publish(ctx context.Context, exchange, routingKey string, payload []byte) error {
	ch, err := p.ensureChannel()
	if err != nil {
		return fmt.Errorf("failed to obtain rabbitmq channel: %w", err)

	}

	if exchange == "" {
		exchange = p.exchange
	}

	msg := amqp.Publishing{
		ContentType:  "application/json",
		DeliveryMode: amqp.Persistent,
		Timestamp:    time.Now().UTC(),
		Body:         payload,
	}

	err = ch.PublishWithContext(
		ctx,
		exchange,
		routingKey,
		false,
		false,
		msg,
	)

	if err != nil {
		return fmt.Errorf("failed to publish message to exchange %s (routingKey: %s): %w", exchange, routingKey, err)
	}

	return nil
}

func (p *RabbitMQPublisher) Close() error {
	p.mu.Lock()
	defer p.mu.Unlock()

	var firstErr error
	if p.ch != nil && !p.ch.IsClosed() {
		if err := p.ch.Close(); err != nil {
			firstErr = err
		}
	}
	if p.conn != nil && !p.conn.IsClosed() {
		if err := p.conn.Close(); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	return firstErr
}
