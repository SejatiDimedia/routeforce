package rabbitmq

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"time"

	"github.com/google/uuid"
	amqp "github.com/rabbitmq/amqp091-go"

	"routeforce/order-service/internal/domain"
	"routeforce/order-service/pkg/pdf"
)

type InvoiceConsumer struct {
	url         string
	exchange    string
	queueName   string
	bindingKeys []string
	outputDir   string

	orderRepo   domain.OrderRepository
	storeRepo   domain.StoreRepository
	staffRepo   domain.StaffRepository
	productRepo domain.ProductRepository
	invoiceRepo domain.InvoiceRepository
}

func NewInvoiceConsumer(
	url, exchange, queueName, outputDir string,
	orderRepo domain.OrderRepository,
	storeRepo domain.StoreRepository,
	staffRepo domain.StaffRepository,
	productRepo domain.ProductRepository,
	invoiceRepo domain.InvoiceRepository,
) *InvoiceConsumer {
	if exchange == "" {
		exchange = "routeforce.events"
	}
	if queueName == "" {
		queueName = "routeforce.invoice.generation"
	}
	if outputDir == "" {
		outputDir = "storage/invoices"
	}

	return &InvoiceConsumer{
		url:         url,
		exchange:    exchange,
		queueName:   queueName,
		bindingKeys: []string{"order.confirmed", "order.updated", "invoice.regenerate"},
		outputDir:   outputDir,
		orderRepo:   orderRepo,
		storeRepo:   storeRepo,
		staffRepo:   staffRepo,
		productRepo: productRepo,
		invoiceRepo: invoiceRepo,
	}
}

// Start menjalankan loop consumer dengan mekanisme reconnect otomatis sampai ctx dibatalkan.
func (c *InvoiceConsumer) Start(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			log.Println("[InvoiceConsumer] Context cancelled, stopping invoice consumer...")
			return
		default:
		}

		err := c.consumeLoop(ctx)
		if err != nil {
			log.Printf("[InvoiceConsumer] Connection/Consumer error: %v. Reconnecting in 3 seconds...", err)
			select {
			case <-ctx.Done():
				return
			case <-time.After(3 * time.Second):
			}
		}
	}
}

func (c *InvoiceConsumer) consumeLoop(ctx context.Context) error {
	conn, err := amqp.Dial(c.url)
	if err != nil {
		return fmt.Errorf("dial error: %w", err)
	}
	defer conn.Close()

	ch, err := conn.Channel()
	if err != nil {
		return fmt.Errorf("channel error: %w", err)
	}
	defer ch.Close()

	// Pastikan Exchange bertipe topic
	err = ch.ExchangeDeclare(
		c.exchange,
		"topic",
		true,  // durable
		false, // auto-delete
		false, // internal
		false, // no-wait
		nil,
	)
	if err != nil {
		return fmt.Errorf("exchange declare error: %w", err)
	}

	// 1. Setup Dead Letter Exchange (DLX) & Dead Letter Queue (DLQ)
	dlxExchange := "routeforce.dlx"
	dlqName := "routeforce.invoices.dlq"
	dlqRoutingKey := "invoices.dead"

	err = ch.ExchangeDeclare(
		dlxExchange,
		"direct",
		true,  // durable
		false, // auto-delete
		false, // internal
		false, // no-wait
		nil,
	)
	if err != nil {
		return fmt.Errorf("dlx exchange declare error: %w", err)
	}

	_, err = ch.QueueDeclare(
		dlqName,
		true,  // durable
		false, // auto-delete
		false, // exclusive
		false, // no-wait
		nil,
	)
	if err != nil {
		return fmt.Errorf("dlq declare error: %w", err)
	}

	if err := ch.QueueBind(dlqName, dlqRoutingKey, dlxExchange, false, nil); err != nil {
		return fmt.Errorf("dlq bind error: %w", err)
	}

	// 2. Deklarasikan Queue durable dengan argument x-dead-letter-*
	args := amqp.Table{
		"x-dead-letter-exchange":    dlxExchange,
		"x-dead-letter-routing-key": dlqRoutingKey,
	}
	q, err := ch.QueueDeclare(
		c.queueName,
		true,  // durable
		false, // auto-delete
		false, // exclusive
		false, // no-wait
		args,  // <-- Pasang args DLQ di sini
	)
	if err != nil {
		return fmt.Errorf("queue declare error: %w", err)
	}

	// Binding queue ke exchange dengan routing keys
	for _, key := range c.bindingKeys {
		if err := ch.QueueBind(q.Name, key, c.exchange, false, nil); err != nil {
			return fmt.Errorf("queue bind error (%s): %w", key, err)
		}
	}

	// Fair dispatching (proses 1 pesan per worker sebelum ACK)
	_ = ch.Qos(1, 0, false)

	msgs, err := ch.Consume(
		q.Name,
		"",    // consumer tag
		false, // autoAck = false (manual ACK untuk menjamin reliability)
		false,
		false,
		false,
		nil,
	)
	if err != nil {
		return fmt.Errorf("consume error: %w", err)
	}

	log.Printf("[InvoiceConsumer] Listening for '%v' on queue '%s'...", c.bindingKeys, q.Name)

	for {
		select {
		case <-ctx.Done():
			return nil
		case msg, ok := <-msgs:
			if !ok {
				return fmt.Errorf("message channel closed")
			}
			c.handleDelivery(ctx, msg)
		}
	}
}

type eventWrapper struct {
	EventID       string          `json:"event_id"`
	EventType     string          `json:"event_type"`
	AggregateType string          `json:"aggregate_type"`
	AggregateID   string          `json:"aggregate_id"`
	Payload       json.RawMessage `json:"payload"`
}

type orderConfirmedPayload struct {
	OrderID string `json:"order_id"`
}

func (c *InvoiceConsumer) handleDelivery(ctx context.Context, msg amqp.Delivery) {
	var p orderConfirmedPayload
	// 1. Coba unmarshal langsung dari root payload (format bawaan OutboxPublisher)
	if err := json.Unmarshal(msg.Body, &p); err == nil && p.OrderID != "" {
		// Sukses, order_id berhasil didapatkan langsung dari root
	} else {
		// 2. Fallback jika pesan dibungkus envelope/wrapper
		var ev eventWrapper
		if err := json.Unmarshal(msg.Body, &ev); err == nil {
			if len(ev.Payload) > 0 {
				_ = json.Unmarshal(ev.Payload, &p)
			}
			if p.OrderID == "" {
				p.OrderID = ev.AggregateID
			}
		}
	}
	if p.OrderID == "" {
		log.Printf("[InvoiceConsumer] Missing order_id in event payload: %s", string(msg.Body))
		_ = msg.Nack(false, false)
		return
	}

	isRegenerate := msg.RoutingKey == "invoice.regenerate" || msg.RoutingKey == "order.updated"

	// 1. Idempotency Check: apakah invoice sudah digenerate sebelumnya? (skip jika bukan regenerasi)
	if !isRegenerate {
		existing, err := c.invoiceRepo.FindByOrderID(ctx, p.OrderID)
		if err == nil && existing != nil && existing.Status == domain.InvoiceStatusReady {
			if _, err := os.Stat(existing.FilePath); err == nil {
				log.Printf("[InvoiceConsumer] Invoice for order %s already exists and ready (%s), skipping.", p.OrderID, existing.InvoiceNumber)
				_ = msg.Ack(false)
				return
			}
		}
	}

	// 2. Ambil detail order dengan mekanisme Retry (maksimal 3x)
	var order *domain.Order
	var err error
	const maxRetries = 3

	for attempt := 1; attempt <= maxRetries; attempt++ {
		order, err = c.orderRepo.FindByID(ctx, p.OrderID)
		if err == nil && order != nil {
			break // ✅ Sukses, keluar dari loop retry
		}

		// Jika error karena data memang tidak ditemukan (bukan server mati), langsung berhenti
		if errors.Is(err, domain.ErrOrderNotFound) {
			break
		}

		log.Printf("[InvoiceConsumer] [Attempt %d/%d] Fetch order %s failed: %v", attempt, maxRetries, p.OrderID, err)
		if attempt < maxRetries {
			// Progressive backoff: jeda 1 detik, 2 detik...
			time.Sleep(time.Duration(attempt) * time.Second)
		}
	}

	if err != nil || order == nil {
		log.Printf("[InvoiceConsumer] Order %s not found or query failed after retries: %v. Sending to DLQ...", p.OrderID, err)
		_ = msg.Nack(false, false) // ❌ Menyerah setelah 3x gagal -> masuk DLQ
		return
	}

	// 3. Ambil data Toko & Sales Rep
	storeName := "Outlet"
	storeAddr := "-"
	if store, err := c.storeRepo.FindByID(ctx, order.StoreID); err == nil && store != nil {
		storeName = store.Name
		storeAddr = store.Address
	}

	salesRepName := "Sales Representative"
	if order.SalesRepID != nil && *order.SalesRepID != "" {
		if staff, err := c.staffRepo.FindByID(ctx, *order.SalesRepID); err == nil && staff != nil {
			salesRepName = staff.Name
		}
	}

	// 4. Susun item produk beserta nama & SKU
	var invoiceItems []pdf.InvoiceItemData
	for _, it := range order.Items {
		pName := "Produk"
		pSKU := "SKU"
		if c.productRepo != nil {
			if prod, err := c.productRepo.FindByID(ctx, it.ProductID); err == nil && prod != nil {
				pName = prod.Name
				pSKU = prod.SKU
			}
		}

		invoiceItems = append(invoiceItems, pdf.InvoiceItemData{
			SKU:         pSKU,
			ProductName: pName,
			Qty:         it.Qty,
			UnitPrice:   it.PriceAtOrder,
			Subtotal:    float64(it.Qty) * it.PriceAtOrder,
		})
	}

	invoiceNumber := fmt.Sprintf("INV/%s/%s", order.CreatedAt.Format("20060102"), order.ID)

	// Catat status awal 'generating' di database
	invRecord := &domain.OrderInvoice{
		ID:            uuid.New().String(),
		OrderID:       order.ID,
		InvoiceNumber: invoiceNumber,
		FilePath:      "",
		FileSizeBytes: 0,
		Status:        domain.InvoiceStatusGenerating,
		CreatedAt:     time.Now().UTC(),
	}
	_ = c.invoiceRepo.Create(ctx, invRecord)

	// 5. Render PDF dokumen
	docData := pdf.InvoiceDocumentData{
		InvoiceNumber: invoiceNumber,
		OrderID:       order.ID,
		OrderDate:     order.CreatedAt,
		StoreName:     storeName,
		StoreAddress:  storeAddr,
		SalesRepName:  salesRepName,
		TotalAmount:   order.TotalAmount,
		Items:         invoiceItems,
	}

	// 5. Render PDF dokumen dengan Retry (jika storage/memory sempat sibuk)
	var filePath string
	var fileSize int64

	for attempt := 1; attempt <= maxRetries; attempt++ {
		filePath, fileSize, err = pdf.GenerateInvoicePDF(docData, c.outputDir)
		if err == nil {
			break // ✅ Sukses render PDF
		}

		log.Printf("[InvoiceConsumer] [Attempt %d/%d] Failed to render PDF for order %s: %v", attempt, maxRetries, order.ID, err)
		if attempt < maxRetries {
			time.Sleep(time.Duration(attempt) * time.Second)
		}
	}

	if err != nil {
		log.Printf("[InvoiceConsumer] Permanent PDF failure for order %s after %d retries. Sending to DLQ...", order.ID, maxRetries)
		_ = c.invoiceRepo.UpdateFailed(ctx, order.ID)
		_ = msg.Nack(false, false) // ❌ Gagal setelah 3x coba -> masuk DLQ
		return
	}

	// 6. Update database ke 'ready' dan manual ACK ke RabbitMQ
	now := time.Now().UTC()
	if err := c.invoiceRepo.UpdateReady(ctx, order.ID, filePath, fileSize, now); err != nil {
		log.Printf("[InvoiceConsumer] Warning: failed to update invoice status to ready: %v", err)
	}

	_ = msg.Ack(false)
	actionPrefix := "✅ Successfully generated"
	if isRegenerate {
		actionPrefix = "🔄 Successfully regenerated"
	}
	log.Printf("[InvoiceConsumer] %s invoice %s for order %s (Size: %d bytes, Path: %s)",
		actionPrefix, invoiceNumber, order.ID, fileSize, filePath)
}
