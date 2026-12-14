package domain

import (
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"
)

var (
	ErrEmptyStoreID            = errors.New("store_id cannot be empty")
	ErrInvalidChannel          = errors.New("invalid channel, must be 'field_visit' or 'self_order'")
	ErrEmptyItems              = errors.New("order must contain at least one item")
	ErrEmptyProductID          = errors.New("product_id cannot be empty")
	ErrInvalidQuantity         = errors.New("item quantity must be greater than zero")
	ErrInvalidPrice            = errors.New("item price cannot be negative")
	ErrOrderNotFound           = errors.New("order not found")
	ErrOrderAlreadyExists      = errors.New("order already exists")
	ErrOrderCannotBeModified   = errors.New("order cannot be modified in its current status")
	ErrOrderCannotBeCancelled  = errors.New("order cannot be cancelled in its current status")
	ErrUnauthorizedOrderAccess = errors.New("unauthorized: order belongs to a different sales rep")
	ErrInsufficientStock       = errors.New("insufficient stock")
	ErrWarehouseNotFound       = errors.New("warehouse not found for territory")
	ErrCreditRiskRejected      = errors.New("order credit risk rejected by AI: must pay Cash on Delivery (COD)")
)

type Channel string

const (
	ChannelFieldVisit Channel = "field_visit"
	ChannelSelfOrder  Channel = "self_order"
)

func (c Channel) IsValid() bool {
	switch c {
	case ChannelFieldVisit, ChannelSelfOrder:
		return true
	default:
		return false
	}
}

type OrderStatus string

const (
	OrderStatusPending   OrderStatus = "pending"
	OrderStatusConfirmed OrderStatus = "confirmed"
	OrderStatusPicking   OrderStatus = "picking"
	OrderStatusShipped   OrderStatus = "shipped"
	OrderStatusDelivered OrderStatus = "delivered"
	OrderStatusCancelled OrderStatus = "cancelled"
)

type PaymentStatus string

const (
	PaymentStatusUnpaid  PaymentStatus = "unpaid"
	PaymentStatusPartial PaymentStatus = "partial"
	PaymentStatusPaid    PaymentStatus = "paid"
)

type ApprovalTier string

const (
	ApprovalTierAuto        ApprovalTier = "AUTO"
	ApprovalTier1Supervisor ApprovalTier = "TIER_1_SUPERVISOR"
	ApprovalTier2Owner      ApprovalTier = "TIER_2_OWNER"
)

type ApprovalLevel string

const (
	ApprovalLevelAutoApproved      ApprovalLevel = "AUTO_APPROVED"
	ApprovalLevelPendingSupervisor ApprovalLevel = "PENDING_SUPERVISOR"
	ApprovalLevelPendingOwner      ApprovalLevel = "PENDING_OWNER"
	ApprovalLevelApproved          ApprovalLevel = "APPROVED"
	ApprovalLevelRejected          ApprovalLevel = "REJECTED"
)

// AuditTrailEntry merepresentasikan entitas log audit kepatuhan (immutable).
type AuditTrailEntry struct {
	ID            string         `json:"id"`
	OrderID       string         `json:"order_id"`
	ActorID       *string        `json:"actor_id,omitempty"`
	ActorName     string         `json:"actor_name"`
	ActorRole     string         `json:"actor_role"`
	Action        string         `json:"action"`
	PreviousState string         `json:"previous_state"`
	NewState      string         `json:"new_state"`
	Reason        string         `json:"reason,omitempty"`
	Metadata      map[string]any `json:"metadata,omitempty"`
	CreatedAt     time.Time      `json:"created_at"`
}

// OrderItem represents a line item in an Order.
type OrderItem struct {
	ID           string
	OrderID      string
	ProductID    string
	Qty          int
	PriceAtOrder float64
	Notes        string
}

// Order represents the aggregate root for an order transaction.
type Order struct {
	ID                   string
	StoreID              string
	SalesRepID           *string
	VisitID              *string
	Channel              Channel
	Status               OrderStatus
	PaymentStatus        PaymentStatus
	TotalAmount          float64
	ApprovalTier         ApprovalTier
	CurrentApprovalLevel ApprovalLevel
	RejectionReason      string
	CreatedAtClient      time.Time
	SyncedAt             *time.Time
	CreatedAt            time.Time
	Items                []OrderItem
}

// NewOrder creates a new Order entity with domain validation and ULID generation.
func NewOrder(
	id string,
	storeID string,
	salesRepID *string,
	visitID *string,
	channel Channel,
	createdAtClient time.Time,
) (*Order, error) {
	if strings.TrimSpace(storeID) == "" {
		return nil, ErrEmptyStoreID
	}
	if !channel.IsValid() {
		return nil, ErrInvalidChannel
	}

	orderID := id
	if orderID == "" {
		generatedID, err := GenerateULID()
		if err != nil {
			return nil, fmt.Errorf("failed to generate order ULID: %w", err)
		}
		orderID = generatedID
	}

	clientTime := createdAtClient
	if clientTime.IsZero() {
		clientTime = time.Now().UTC()
	}

	return &Order{
		ID:                   orderID,
		StoreID:              strings.TrimSpace(storeID),
		SalesRepID:           salesRepID,
		VisitID:              visitID,
		Channel:              channel,
		Status:               OrderStatusPending,
		PaymentStatus:        PaymentStatusUnpaid,
		TotalAmount:          0,
		CreatedAtClient:      clientTime,
		CreatedAt:            time.Now().UTC(),
		Items:                make([]OrderItem, 0),
		ApprovalTier:         ApprovalTier1Supervisor,
		CurrentApprovalLevel: ApprovalLevelPendingSupervisor,
		RejectionReason:      "",
	}, nil
}

// AddItem adds an item to the order and recalculates the total amount.
func (o *Order) AddItem(itemID string, productID string, qty int, priceAtOrder float64, notes string) error {
	if strings.TrimSpace(productID) == "" {
		return ErrEmptyProductID
	}
	if qty <= 0 {
		return ErrInvalidQuantity
	}
	if priceAtOrder < 0 {
		return ErrInvalidPrice
	}

	id := itemID
	if id == "" {
		generatedUUID, err := GenerateUUIDv4()
		if err != nil {
			return fmt.Errorf("failed to generate item UUID: %w", err)
		}
		id = generatedUUID
	}

	item := OrderItem{
		ID:           id,
		OrderID:      o.ID,
		ProductID:    strings.TrimSpace(productID),
		Qty:          qty,
		PriceAtOrder: priceAtOrder,
		Notes:        strings.TrimSpace(notes),
	}

	o.Items = append(o.Items, item)
	o.TotalAmount += float64(qty) * priceAtOrder
	return nil
}

// Confirm marks the order as confirmed.
func (o *Order) Confirm() {
	o.Status = OrderStatusConfirmed
}

// CanBeModified returns true only if the order is still in pending status.
func (o *Order) CanBeModified() bool {
	return o.Status == OrderStatusPending
}

// CanBeCancelled returns true if the order is in a cancellable status (pending or confirmed).
func (o *Order) CanBeCancelled() bool {
	return o.Status == OrderStatusPending || o.Status == OrderStatusConfirmed
}

// ClearItems resets the items slice and total amount to zero for item replacements.
func (o *Order) ClearItems() {
	o.Items = make([]OrderItem, 0)
	o.TotalAmount = 0
}

// Cancel updates the order status to cancelled if allowed by business rules.
func (o *Order) Cancel() error {
	if !o.CanBeCancelled() {
		return ErrOrderCannotBeCancelled
	}
	o.Status = OrderStatusCancelled
	return nil
}

// Validate ensures business invariants before persistence.
func (o *Order) Validate() error {
	if strings.TrimSpace(o.StoreID) == "" {
		return ErrEmptyStoreID
	}
	if !o.Channel.IsValid() {
		return ErrInvalidChannel
	}
	if len(o.Items) == 0 {
		return ErrEmptyItems
	}
	return nil
}

// Crockford's Base32 encoding characters (excludes I, L, O, U to avoid ambiguity)
const crockfordBase32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

// GenerateULID produces a 26-character Crockford Base32 ULID compatible with ULID spec.
func GenerateULID() (string, error) {
	now := time.Now().UTC().UnixMilli()

	// 48-bit timestamp (6 bytes)
	var timestampBytes [6]byte
	timestampBytes[0] = byte(now >> 40)
	timestampBytes[1] = byte(now >> 32)
	timestampBytes[2] = byte(now >> 24)
	timestampBytes[3] = byte(now >> 16)
	timestampBytes[4] = byte(now >> 8)
	timestampBytes[5] = byte(now)

	// 80-bit randomness (10 bytes)
	var randomBytes [10]byte
	if _, err := io.ReadFull(rand.Reader, randomBytes[:]); err != nil {
		return "", err
	}

	// 16 bytes total
	var b [16]byte
	copy(b[0:6], timestampBytes[:])
	copy(b[6:16], randomBytes[:])

	// Encode 128-bit array to 26 Base32 characters
	var ulid [26]byte
	ulid[0] = crockfordBase32[(b[0]&224)>>5]
	ulid[1] = crockfordBase32[b[0]&31]
	ulid[2] = crockfordBase32[(b[1]&248)>>3]
	ulid[3] = crockfordBase32[((b[1]&7)<<2)|((b[2]&192)>>6)]
	ulid[4] = crockfordBase32[(b[2]&62)>>1]
	ulid[5] = crockfordBase32[((b[2]&1)<<4)|((b[3]&240)>>4)]
	ulid[6] = crockfordBase32[((b[3]&15)<<1)|((b[4]&128)>>7)]
	ulid[7] = crockfordBase32[(b[4]&124)>>2]
	ulid[8] = crockfordBase32[((b[4]&3)<<3)|((b[5]&224)>>5)]
	ulid[9] = crockfordBase32[b[5]&31]

	ulid[10] = crockfordBase32[(b[6]&248)>>3]
	ulid[11] = crockfordBase32[((b[6]&7)<<2)|((b[7]&192)>>6)]
	ulid[12] = crockfordBase32[(b[7]&62)>>1]
	ulid[13] = crockfordBase32[((b[7]&1)<<4)|((b[8]&240)>>4)]
	ulid[14] = crockfordBase32[((b[8]&15)<<1)|((b[9]&128)>>7)]
	ulid[15] = crockfordBase32[(b[9]&124)>>2]
	ulid[16] = crockfordBase32[((b[9]&3)<<3)|((b[10]&224)>>5)]
	ulid[17] = crockfordBase32[b[10]&31]
	ulid[18] = crockfordBase32[(b[11]&248)>>3]
	ulid[19] = crockfordBase32[((b[11]&7)<<2)|((b[12]&192)>>6)]
	ulid[20] = crockfordBase32[(b[12]&62)>>1]
	ulid[21] = crockfordBase32[((b[12]&1)<<4)|((b[13]&240)>>4)]
	ulid[22] = crockfordBase32[((b[13]&15)<<1)|((b[14]&128)>>7)]
	ulid[23] = crockfordBase32[(b[14]&124)>>2]
	ulid[24] = crockfordBase32[((b[14]&3)<<3)|((b[15]&224)>>5)]
	ulid[25] = crockfordBase32[b[15]&31]

	return string(ulid[:]), nil
}

// GenerateUUIDv4 generates a standard RFC4122 v4 UUID string.
func GenerateUUIDv4() (string, error) {
	var uuid [16]byte
	if _, err := io.ReadFull(rand.Reader, uuid[:]); err != nil {
		return "", err
	}
	uuid[6] = (uuid[6] & 0x0f) | 0x40 // Version 4
	uuid[8] = (uuid[8] & 0x3f) | 0x80 // Variant RFC4122

	return fmt.Sprintf("%08x-%04x-%04x-%04x-%012x",
		uuid[0:4], uuid[4:6], uuid[6:8], uuid[8:10], uuid[10:16]), nil
}

// DetermineApprovalTier mengevaluasi tier persetujuan berdasarkan nilai order & keputusan AI risk.
func (o *Order) DetermineApprovalTier(aiDecision string) {
	if o.TotalAmount > 50000000 || aiDecision == "HIGH_RISK" || aiDecision == "FORCE_COD" {
		o.ApprovalTier = ApprovalTier2Owner
		o.CurrentApprovalLevel = ApprovalLevelPendingSupervisor
		o.Status = OrderStatusPending
		return
	}

	if o.TotalAmount >= 10000000 || aiDecision == "SUPERVISOR_APPROVAL_REQUIRED" {
		o.ApprovalTier = ApprovalTier1Supervisor
		o.CurrentApprovalLevel = ApprovalLevelPendingSupervisor
		o.Status = OrderStatusPending
		return
	}

	// Auto-approve untuk order < Rp 10.000.000 dengan kredit aman
	o.ApprovalTier = ApprovalTierAuto
	o.CurrentApprovalLevel = ApprovalLevelAutoApproved
	o.Confirm()
}

// Approve menjalankan aturan transisi state berjenjang (Two-Eye Principle).
func (o *Order) Approve(approverRole StaffRole, approverName string, reason string) (action string, newState ApprovalLevel, isFullyConfirmed bool, err error) {
	if o.Status != OrderStatusPending {
		return "", "", false, ErrOrderCannotBeModified
	}

	// Owner memiliki wewenang eksekutif tertinggi (Final Sign-off)
	if approverRole == RoleOwner {
		o.Status = OrderStatusConfirmed
		o.CurrentApprovalLevel = ApprovalLevelApproved
		if o.ApprovalTier == ApprovalTier2Owner {
			return "TIER2_APPROVED", ApprovalLevelApproved, true, nil
		}
		return "TIER1_APPROVED", ApprovalLevelApproved, true, nil
	}

	// Supervisor approval
	if approverRole == RoleSupervisor {
		if o.ApprovalTier == ApprovalTier2Owner {
			if o.CurrentApprovalLevel == ApprovalLevelPendingOwner {
				return "", "", false, ErrOrderCannotBeModified
			}
			// Tier 1 selesai oleh Supervisor, dinaikkan ke Tier 2 (Owner)
			o.CurrentApprovalLevel = ApprovalLevelPendingOwner
			return "TIER1_ENDORSED", ApprovalLevelPendingOwner, false, nil
		}

		// Tier 1 standar langsung dikonfirmasi
		o.Status = OrderStatusConfirmed
		o.CurrentApprovalLevel = ApprovalLevelApproved
		return "TIER1_APPROVED", ApprovalLevelApproved, true, nil
	}

	return "", "", false, errors.New("insufficient permissions to approve order")
}

// Reject membatalkan pesanan dan mencatat alasan penolakan wajib untuk audit log.
func (o *Order) Reject(rejectorRole StaffRole, rejectorName string, reason string) error {
	if !o.CanBeCancelled() {
		return ErrOrderCannotBeCancelled
	}
	if strings.TrimSpace(reason) == "" {
		return errors.New("rejection reason is required for compliance audit")
	}
	o.Status = OrderStatusCancelled
	o.CurrentApprovalLevel = ApprovalLevelRejected
	o.RejectionReason = strings.TrimSpace(reason)
	return nil
}
