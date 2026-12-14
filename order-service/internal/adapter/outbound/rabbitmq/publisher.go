package rabbitmq

import (
	"context"
	"fmt"
	"net"
	"sync"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"

	"routeforce/order-service/internal/domain"
)

const publishTimeout = 5 * time.Second

type RabbitMQPublisher struct {
	url      string
	exchange string

	mu      sync.Mutex
	socket  net.Conn
	conn    *amqp.Connection
	ch      *amqp.Channel
	returns <-chan amqp.Return
	closed  bool
}

func NewRabbitMQPublisher(url, exchange string) *RabbitMQPublisher {
	if exchange == "" {
		exchange = "routeforce.events"
	}
	return &RabbitMQPublisher{url: url, exchange: exchange}
}

// connect is called with mu held and adds confirm mode to every new channel.
func (p *RabbitMQPublisher) connect(ctx context.Context) error {
	p.disconnect()
	var socket net.Conn
	deadline, _ := ctx.Deadline()
	conn, err := amqp.DialConfig(p.url, amqp.Config{
		Dial: func(network, addr string) (net.Conn, error) {
			var dialer net.Dialer
			raw, err := dialer.DialContext(ctx, network, addr)
			if err != nil {
				return nil, err
			}
			if err := raw.SetDeadline(deadline); err != nil {
				_ = raw.Close()
				return nil, err
			}
			socket = raw
			return socket, nil
		},
	})
	if err != nil {
		if socket != nil {
			_ = socket.Close()
		}
		return fmt.Errorf("dial RabbitMQ: %w", err)
	}
	p.socket, p.conn = socket, conn
	if err := socket.SetDeadline(deadline); err != nil {
		p.disconnect()
		return fmt.Errorf("set RabbitMQ setup deadline: %w", err)
	}
	ch, err := conn.Channel()
	if err != nil {
		p.disconnect()
		return fmt.Errorf("open RabbitMQ channel: %w", err)
	}
	if err := ch.ExchangeDeclare(p.exchange, "topic", true, false, false, false, nil); err != nil {
		p.disconnect()
		return fmt.Errorf("declare RabbitMQ exchange %s: %w", p.exchange, err)
	}
	if err := ch.Confirm(false); err != nil {
		p.disconnect()
		return fmt.Errorf("enable RabbitMQ publisher confirms: %w", err)
	}
	p.ch = ch
	p.returns = ch.NotifyReturn(make(chan amqp.Return, 1))
	if err := socket.SetDeadline(time.Time{}); err != nil {
		p.disconnect()
		return fmt.Errorf("clear RabbitMQ setup deadline: %w", err)
	}
	return nil
}

func (p *RabbitMQPublisher) Publish(ctx context.Context, exchange, routingKey, messageID string, payload []byte) error {
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.closed {
		return amqp.ErrClosed
	}
	ctx, cancel := context.WithTimeout(ctx, publishTimeout)
	defer cancel()
	if err := ctx.Err(); err != nil {
		return err
	}
	if p.ch == nil || p.ch.IsClosed() || p.conn.IsClosed() {
		if err := p.connect(ctx); err != nil {
			return err
		}
	}
	if exchange == "" {
		exchange = p.exchange
	}

	deadline, _ := ctx.Deadline()
	if err := p.socket.SetWriteDeadline(deadline); err != nil {
		p.disconnect()
		return fmt.Errorf("set RabbitMQ write deadline: %w", err)
	}
	confirmation, err := p.ch.PublishWithDeferredConfirmWithContext(ctx, exchange, routingKey, true, false, amqp.Publishing{
		ContentType:  "application/json",
		DeliveryMode: amqp.Persistent,
		MessageId:    messageID,
		Timestamp:    time.Now().UTC(),
		Body:         payload,
	})
	if err != nil {
		p.disconnect()
		return fmt.Errorf("publish RabbitMQ message: %w", err)
	}
	if confirmation == nil {
		p.disconnect()
		return fmt.Errorf("RabbitMQ publisher confirm was not enabled")
	}
	ack, err := confirmation.WaitContext(ctx)
	if err != nil {
		p.disconnect()
		return fmt.Errorf("wait for RabbitMQ publisher confirm: %w", err)
	}
	if !ack {
		p.disconnect()
		return fmt.Errorf("RabbitMQ did not acknowledge publish to %s with routing key %s", exchange, routingKey)
	}
	returns := p.returns
	if err := p.socket.SetWriteDeadline(time.Time{}); err != nil {
		p.disconnect()
	}

	// For a mandatory publish, RabbitMQ sends basic.return before basic.ack.
	// The mutex keeps one message in flight so a buffered return belongs to this publish.
	select {
	case returned, ok := <-returns:
		if ok {
			return fmt.Errorf("%w: exchange %s, routing key %s, %s", domain.ErrEventUnroutable, returned.Exchange, returned.RoutingKey, returned.ReplyText)
		}
	default:
	}
	return nil
}

func (p *RabbitMQPublisher) disconnect() {
	if p.socket != nil {
		_ = p.socket.Close()
	}
	p.socket, p.conn, p.ch, p.returns = nil, nil, nil, nil
}

func (p *RabbitMQPublisher) Close() error {
	p.mu.Lock()
	defer p.mu.Unlock()

	p.closed = true
	if p.conn == nil || p.conn.IsClosed() {
		p.disconnect()
		return nil
	}
	defer p.disconnect()
	return p.conn.CloseDeadline(time.Now().Add(time.Second))
}
