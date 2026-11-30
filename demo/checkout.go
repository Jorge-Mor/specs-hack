package main

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync/atomic"
	"time"
)

// Product is the garment shown in the painting. It is what the label displays;
// the checkout backend decides what is actually quoted and ordered.
type Product struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	Maker       string  `json:"maker"`
	Store       string  `json:"store"`
	URL         string  `json:"url"`
	Description string  `json:"description"`
	Price       float64 `json:"price"`
	Shipping    float64 `json:"shipping"`
	Currency    string  `json:"currency"`
	// The day the price and sizes above were read off the store's page.
	Checked string `json:"checked"`
	Sizes   []Size `json:"sizes"`
}

type Size struct {
	Label     string `json:"label"`
	Available bool   `json:"available"`
}

func parseProduct(raw []byte) (Product, error) {
	var p Product
	if err := json.Unmarshal(raw, &p); err != nil {
		return p, fmt.Errorf("product.json: %w", err)
	}
	if p.Name == "" || p.Currency == "" || len(p.Sizes) == 0 || p.Price <= 0 {
		return p, fmt.Errorf("product.json: name, currency, price and sizes are required")
	}
	return p, nil
}

func (p Product) size(label string) (Size, bool) {
	for _, s := range p.Sizes {
		if s.Label == label {
			return s, true
		}
	}
	return Size{}, false
}

// Outcome statuses the Lens and the web demo branch on. Keep this list short:
// every status needs its own screen on the label.
const (
	StatusQuoted       = "quoted"        // review screen: lines and total, nothing bought
	StatusConfirmed    = "confirmed"     // the store gave an order number
	StatusSoldOut      = "sold_out"      // the size cannot be bought; nothing bought
	StatusDeclined     = "declined"      // the card was declined; nothing bought
	StatusPriceChanged = "price_changed" // the store's total exceeds what the wearer agreed to; nothing bought
	StatusUnknown      = "unknown"       // an order may exist: never retry, tell the wearer
	StatusFailed       = "failed"        // nothing bought; Retryable says whether trying again can help
)

type Outcome struct {
	Status    string `json:"status"`
	Code      string `json:"code,omitempty"`
	Message   string `json:"message,omitempty"`
	Retryable bool   `json:"retryable,omitempty"`
	Quote     *Quote `json:"quote,omitempty"`
	Order     *Order `json:"order,omitempty"`
}

type Quote struct {
	ID        string  `json:"id"`
	Size      string  `json:"size"`
	Lines     []Line  `json:"lines"`
	Subtotal  float64 `json:"subtotal"`
	Shipping  float64 `json:"shipping"`
	Tax       float64 `json:"tax"`
	Total     float64 `json:"total"`
	Currency  string  `json:"currency"`
	TotalText string  `json:"total_text"`
	Final     bool    `json:"final"`
	// Ophelia's booking id for the rehearsal, when the quote came from Ophelia.
	BookingID string `json:"booking_id,omitempty"`
	// When the store's own checkout showed this total, if it came from a
	// real store (RFC 3339).
	StoreCheckedAt string `json:"store_checked_at,omitempty"`
	StoreHost      string `json:"store_host,omitempty"`
}

type Line struct {
	Name      string  `json:"name"`
	Quantity  int     `json:"quantity"`
	UnitPrice float64 `json:"unit_price"`
	LineTotal float64 `json:"line_total"`
}

type Order struct {
	Number    string  `json:"number"`
	Total     float64 `json:"total"`
	Currency  string  `json:"currency"`
	TotalText string  `json:"total_text"`
	BookingID string  `json:"booking_id,omitempty"`
	// Placed on Ophelia's practice shop: nothing bought, nothing charged.
	Practice bool `json:"practice,omitempty"`
}

type Scenario struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

// Checkout rehearses an order (quote) and places it. Implementations never
// return a Go error for business outcomes: everything the wearer can see is an
// Outcome.
type Checkout interface {
	Mode() string
	Label() string
	Scenarios() []Scenario
	Quote(ctx context.Context, size, idempotencyKey string) Outcome
	Place(ctx context.Context, q Quote, idempotencyKey, scenario string) Outcome
}

func hasScenario(c Checkout, id string) bool {
	if id == "" {
		return true
	}
	for _, s := range c.Scenarios() {
		if s.ID == id {
			return true
		}
	}
	return false
}

func formatMoney(amount float64, currency string) string {
	switch strings.ToUpper(currency) {
	case "EUR":
		return fmt.Sprintf("€%.2f", amount)
	case "USD":
		return fmt.Sprintf("$%.2f", amount)
	case "GBP":
		return fmt.Sprintf("£%.2f", amount)
	}
	return fmt.Sprintf("%.2f %s", amount, strings.ToUpper(currency))
}

// fixtureCheckout runs fully offline. Its outcomes mirror the Ophelia statuses
// so every screen can be rehearsed without a network.
type fixtureCheckout struct {
	product Product
	delay   time.Duration
	orders  atomic.Int64
}

func newFixtureCheckout(p Product, delay time.Duration) *fixtureCheckout {
	return &fixtureCheckout{product: p, delay: delay}
}

func (f *fixtureCheckout) Mode() string { return "fixture" }

func (f *fixtureCheckout) Label() string { return "Offline fixture checkout" }

func (f *fixtureCheckout) Scenarios() []Scenario {
	return []Scenario{
		{"success", "Order succeeds"},
		{"sold_out", "Size sells out before confirm"},
		{"declined", "Card declined"},
		{"unknown", "Store lost after the order press"},
		{"store_down", "Store unreachable (retryable)"},
	}
}

func (f *fixtureCheckout) wait(ctx context.Context, d time.Duration) bool {
	select {
	case <-time.After(d):
		return true
	case <-ctx.Done():
		return false
	}
}

func (f *fixtureCheckout) Quote(ctx context.Context, size, _ string) Outcome {
	if !f.wait(ctx, f.delay) {
		return Outcome{Status: StatusFailed, Code: "canceled", Retryable: true, Message: "Request canceled."}
	}
	p := f.product
	total := p.Price + p.Shipping
	return Outcome{Status: StatusQuoted, Quote: &Quote{
		Size:      size,
		Lines:     []Line{{Name: fmt.Sprintf("%s (%s)", p.Name, size), Quantity: 1, UnitPrice: p.Price, LineTotal: p.Price}},
		Subtotal:  p.Price,
		Shipping:  p.Shipping,
		Total:     total,
		Currency:  p.Currency,
		TotalText: "Total " + formatMoney(total, p.Currency),
		Final:     true,
	}}
}

func (f *fixtureCheckout) Place(ctx context.Context, q Quote, _, scenario string) Outcome {
	if !f.wait(ctx, 2*f.delay) {
		return Outcome{Status: StatusFailed, Code: "canceled", Message: "Request canceled. Nothing was ordered."}
	}
	switch scenario {
	case "sold_out":
		return Outcome{Status: StatusSoldOut, Code: "out_of_stock", Message: fmt.Sprintf("Size %s sold out while you were deciding. Nothing was ordered.", q.Size)}
	case "declined":
		return Outcome{Status: StatusDeclined, Code: "card_declined", Message: "The store declined the card. Nothing was ordered."}
	case "unknown":
		return Outcome{Status: StatusUnknown, Code: "transaction_status_unknown", Message: "The order button was pressed and the store stopped answering. It may have been placed. Don't order again; check for a confirmation email."}
	case "store_down":
		return Outcome{Status: StatusFailed, Code: "runner_transport", Retryable: true, Message: "Couldn't reach the store. Nothing was ordered."}
	}
	n := f.orders.Add(1)
	return Outcome{Status: StatusConfirmed, Order: &Order{
		Number:    fmt.Sprintf("DEMO-%06d", 104200+n),
		Total:     q.Total,
		Currency:  q.Currency,
		TotalText: formatMoney(q.Total, q.Currency),
	}}
}
