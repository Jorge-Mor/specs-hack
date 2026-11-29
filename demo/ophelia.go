package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// practiceHost is the only site this demo will order on. Ophelia answers it
// itself: nothing is bought or charged. Any other host is a real store.
const practiceHost = "opheliapractice.com"

// Practice cards (https://www.opheliaos.com/docs/v3/practice#test-cards).
var practiceCards = map[string]string{
	"success":  "4242424242424242",
	"declined": "4000000000000002",
	"unknown":  "4000000000000119",
}

type Customer struct {
	Name    string          `json:"name"`
	Email   string          `json:"email"`
	Phone   string          `json:"phone"`
	Address CustomerAddress `json:"address"`
}

type CustomerAddress struct {
	Street  string `json:"street"`
	City    string `json:"city"`
	State   string `json:"state"`
	ZipCode string `json:"zip_code"`
	Country string `json:"country"`
}

type opheliaCheckout struct {
	baseURL    string
	apiKey     string
	productURL string
	timing     string
	customer   Customer
	client     *http.Client
	poll       time.Duration
	pollFor    time.Duration
}

func newOpheliaCheckout(baseURL, apiKey, productURL, timing string, customer Customer) (*opheliaCheckout, error) {
	if apiKey == "" {
		return nil, errors.New("CHECKOUT=practice needs OPHELIA_API_KEY")
	}
	u, err := url.Parse(productURL)
	if err != nil || u.Scheme != "https" {
		return nil, fmt.Errorf("OPHELIA_PRODUCT_URL must be an https URL, got %q", productURL)
	}
	if u.Hostname() != practiceHost {
		return nil, fmt.Errorf("OPHELIA_PRODUCT_URL host %q is a real store; this demo only orders on %s", u.Hostname(), practiceHost)
	}
	switch timing {
	case "live", "fast", "instant":
	default:
		return nil, fmt.Errorf("OPHELIA_PRACTICE_TIMING must be live, fast or instant, got %q", timing)
	}
	return &opheliaCheckout{
		baseURL:    strings.TrimRight(baseURL, "/"),
		apiKey:     apiKey,
		productURL: productURL,
		timing:     timing,
		customer:   customer,
		// A completing practice booking takes ~75 s at live timing and up to
		// 220 s under the slow scenario.
		client:  &http.Client{Timeout: 5 * time.Minute},
		poll:    3 * time.Second,
		pollFor: 5 * time.Minute,
	}, nil
}

func (o *opheliaCheckout) Mode() string { return "practice" }

func (o *opheliaCheckout) Label() string { return "Ophelia v3 · practice shop" }

func (o *opheliaCheckout) Scenarios() []Scenario {
	return []Scenario{
		{"success", "Order succeeds (card 4242…)"},
		{"declined", "Card declined (4000…0002)"},
		{"unknown", "Drive lost after the order press (4000…0119)"},
		{"blocked", "Store bot wall (retryable)"},
	}
}

// v3Response holds the fields of a v3 booking answer this demo reads.
// https://www.opheliaos.com/docs.md §36–§42
type v3Response struct {
	Status             string          `json:"status"`
	BookingID          string          `json:"booking_id"`
	AttemptID          string          `json:"attempt_id"`
	ErrorCode          string          `json:"error_code"`
	Error              json.RawMessage `json:"error"`
	Message            string          `json:"message"`
	ChallengeType      string          `json:"challenge_type"`
	ConfirmationNumber string          `json:"confirmation_number"`
	Confirmation       *struct {
		OrderNumber string   `json:"order_number"`
		Total       string   `json:"total"`
		TotalAmount *float64 `json:"total_amount"`
		Currency    string   `json:"currency"`
	} `json:"confirmation"`
	AmountCents *int64 `json:"amount_cents"`
	Currency    string `json:"currency"`
	Booking     *struct {
		AlertBookingCreated json.RawMessage `json:"ALERT_BOOKING_CREATED"`
		Purchase            *struct {
			Quote *v3Quote `json:"quote"`
		} `json:"purchase"`
	} `json:"booking"`
	Missing []struct {
		Role   string   `json:"role"`
		Prompt string   `json:"prompt"`
		Values []string `json:"values"`
	} `json:"missing"`
}

type v3Quote struct {
	Breakdown struct {
		Shipping float64 `json:"shipping"`
		Subtotal float64 `json:"subtotal"`
		Tax      float64 `json:"tax"`
		Total    float64 `json:"total"`
	} `json:"breakdown"`
	Currency string `json:"currency"`
	Final    bool   `json:"final"`
	Lines    []struct {
		LineTotal float64 `json:"line_total"`
		Name      string  `json:"name"`
		Quantity  int     `json:"quantity"`
		UnitPrice float64 `json:"unit_price"`
	} `json:"lines"`
	Total       string   `json:"total"`
	TotalAmount *float64 `json:"total_amount"`
}

// errorText returns the human message and the error code of a refusal.
// Refusals before v3 runs put the code in `error`; drive failures put a
// sentence in `error` and the code in `error_code`.
func (r v3Response) errorText() (code, text string) {
	var s string
	_ = json.Unmarshal(r.Error, &s)
	code = r.ErrorCode
	if code == "" && s != "" && !strings.ContainsAny(s, " :") {
		code = s
	}
	text = s
	if r.Message != "" {
		text = r.Message
	}
	return code, text
}

func (r v3Response) bookingCreatedAlert() bool {
	a := r.Booking
	if a == nil || len(a.AlertBookingCreated) == 0 {
		return false
	}
	v := strings.TrimSpace(string(a.AlertBookingCreated))
	return v != "null" && v != "false" && v != `""`
}

// mapQuote turns a `begin` answer into an Outcome. Nothing was bought on any
// path except ALERT_BOOKING_CREATED, where a booking may exist.
func mapQuote(httpStatus int, r v3Response, size string) Outcome {
	if r.bookingCreatedAlert() {
		return Outcome{Status: StatusUnknown, Code: "ALERT_BOOKING_CREATED", Message: "The rehearsal landed on a confirmation page. An order may exist; check with the store before ordering."}
	}
	code, text := r.errorText()
	if httpStatus == http.StatusOK && r.Status == "succeeded" {
		if r.Booking == nil || r.Booking.Purchase == nil || r.Booking.Purchase.Quote == nil || r.Booking.Purchase.Quote.TotalAmount == nil {
			return Outcome{Status: StatusFailed, Code: "quote_unavailable", Retryable: true, Message: "The store reached checkout but showed no total. Nothing was ordered."}
		}
		q := r.Booking.Purchase.Quote
		out := &Quote{
			Size:      size,
			Subtotal:  q.Breakdown.Subtotal,
			Shipping:  q.Breakdown.Shipping,
			Tax:       q.Breakdown.Tax,
			Total:     *q.TotalAmount,
			Currency:  q.Currency,
			TotalText: q.Total,
			Final:     q.Final,
			BookingID: r.BookingID,
		}
		for _, l := range q.Lines {
			out.Lines = append(out.Lines, Line{Name: l.Name, Quantity: l.Quantity, UnitPrice: l.UnitPrice, LineTotal: l.LineTotal})
		}
		return Outcome{Status: StatusQuoted, Quote: out}
	}
	switch code {
	case "out_of_stock", "variant_unavailable":
		return Outcome{Status: StatusSoldOut, Code: code, Message: fmt.Sprintf("Size %s is sold out at the store.", size)}
	}
	return failedOutcome(httpStatus, code, text)
}

// mapOrder turns a `commit` answer into an Outcome. The only statuses that
// may hide a placed order are confirmed and unknown; everything else is a
// refusal before the final press (docs.md §39, §42).
func mapOrder(httpStatus int, r v3Response) Outcome {
	code, text := r.errorText()
	if httpStatus == http.StatusOK && r.Status == "succeeded" {
		number := r.ConfirmationNumber
		if number == "" && r.Confirmation != nil {
			number = r.Confirmation.OrderNumber
		}
		if number == "" {
			return Outcome{Status: StatusUnknown, Code: "no_confirmation_number", Message: "The store finished without showing an order number. Check for a confirmation email before ordering again."}
		}
		order := &Order{Number: number, Currency: r.Currency, BookingID: r.BookingID}
		if c := r.Confirmation; c != nil {
			order.TotalText = c.Total
			if c.TotalAmount != nil {
				order.Total = *c.TotalAmount
			}
			if c.Currency != "" {
				order.Currency = c.Currency
			}
		}
		if order.Total == 0 && r.AmountCents != nil {
			order.Total = float64(*r.AmountCents) / 100
		}
		if order.TotalText == "" && order.Total > 0 {
			order.TotalText = formatMoney(order.Total, order.Currency)
		}
		return Outcome{Status: StatusConfirmed, Order: order}
	}
	switch code {
	case "out_of_stock", "variant_unavailable":
		return Outcome{Status: StatusSoldOut, Code: code, Message: "That size sold out before the order went through. Nothing was ordered."}
	case "card_declined":
		return Outcome{Status: StatusDeclined, Code: code, Message: "The store declined the card. Nothing was ordered."}
	case "over_max_total":
		return Outcome{Status: StatusPriceChanged, Code: code, Message: "The store's total is now higher than the price you agreed to. Nothing was ordered."}
	case "transaction_status_unknown", "not_confirmed_after_otp", "booked_a_different_entity":
		return Outcome{Status: StatusUnknown, Code: code, Message: "The order button was pressed and no confirmation came back. It may have been placed. Don't order again; check for a confirmation email."}
	}
	if httpStatus == http.StatusAccepted && r.Status == "requires_action" {
		return Outcome{Status: StatusFailed, Code: "requires_action:" + r.ChallengeType, Message: "The store asked for a step the glasses can't complete, so the order was stopped. It almost certainly didn't go through."}
	}
	// docs.md §42: any other failure at commit, outside the refusals listed
	// there, must be checked with the store before booking again.
	if httpStatus == http.StatusOK || (httpStatus == http.StatusConflict && !refusedBeforePress[code]) {
		return Outcome{Status: StatusUnknown, Code: code, Message: "The store's answer doesn't say whether the order was placed. Check for a confirmation email before ordering again."}
	}
	return failedOutcome(httpStatus, code, text)
}

// 409 codes answered before any press that could book (docs.md §39, §42).
var refusedBeforePress = map[string]bool{
	"booking_error": true, "offer_gone": true, "offer_expired": true, "entity_not_reached": true,
	"commitment_refused": true, "no_site": true, "unresolvable_site": true, "private_address": true,
	"unaddressable_entity": true, "no_bookable_action": true, "no_action_found": true, "drive_lost": true,
	"payment_link_expired": true, "no_results": true, "search_error": true, "term_not_applied": true,
	"location_not_applied": true, "no_availability": true,
	"cart_mismatch": true, "currency_mismatch": true, "variant_unavailable": true, "selection_unconfirmed": true,
	"out_of_stock": true, "not_bookable_here": true, "address_rejected": true, "payment_method_unavailable": true,
	"quote_unavailable": true, "total_unreadable": true, "order_refused": true, "card_declined": true,
	"over_max_total": true,
}

func failedOutcome(httpStatus int, code, text string) Outcome {
	retryable := httpStatus == http.StatusTooManyRequests || httpStatus >= 500
	msg := "The store couldn't complete checkout. Nothing was ordered."
	switch {
	case httpStatus == http.StatusUnauthorized || httpStatus == http.StatusForbidden || httpStatus == http.StatusPaymentRequired:
		msg = "The checkout service refused this demo's API key. Nothing was ordered."
	case retryable:
		msg = "The store is busy or unreachable. Nothing was ordered; try again."
	case httpStatus == http.StatusUnprocessableEntity:
		msg = "The store needs a choice the label didn't send. Nothing was ordered."
	}
	if text != "" {
		log.Printf("ophelia: HTTP %d %s: %s", httpStatus, code, text)
	}
	if code == "" {
		code = fmt.Sprintf("http_%d", httpStatus)
	}
	return Outcome{Status: StatusFailed, Code: code, Retryable: retryable, Message: msg}
}

func (o *opheliaCheckout) orderBody(size, key string) map[string]any {
	return map[string]any{
		"url":             o.productURL,
		"idempotency_key": key,
		"quantity":        1,
		"selections":      map[string]string{"size": size},
		"customer":        o.customer,
	}
}

func (o *opheliaCheckout) Quote(ctx context.Context, size, idempotencyKey string) Outcome {
	body := o.orderBody(size, "specs-q-"+idempotencyKey)
	body["authorize"] = map[string]any{"max_commitment": "begin", "fill_identity": true}
	status, r, err := o.do(ctx, http.MethodPost, "/v3/bookings", body, "")
	if err != nil {
		log.Printf("ophelia: quote transport: %v", err)
		return Outcome{Status: StatusFailed, Code: "transport", Retryable: true, Message: "Couldn't reach the checkout service. Nothing was ordered."}
	}
	return mapQuote(status, r, size)
}

func (o *opheliaCheckout) Place(ctx context.Context, q Quote, idempotencyKey, scenario string) Outcome {
	card, ok := practiceCards[scenario]
	if !ok {
		card = practiceCards["success"]
	}
	header := ""
	if scenario == "blocked" {
		header = "blocked"
	}
	body := o.orderBody(q.Size, "specs-o-"+idempotencyKey)
	body["card"] = map[string]string{
		"number": card, "exp": "12/30", "cvv": "123", "name": o.customer.Name,
		"street_address": o.customer.Address.Street, "city": o.customer.Address.City,
		"state": o.customer.Address.State, "postal_code": o.customer.Address.ZipCode,
		"country": o.customer.Address.Country,
	}
	// The ceiling is the total the wearer reviewed, so a higher store total
	// is refused before the order button (409 over_max_total).
	body["authorize"] = map[string]any{"fill_identity": true, "max_total": q.Total, "currency": q.Currency}

	status, r, err := o.do(ctx, http.MethodPost, "/v3/bookings", body, header)
	if err != nil {
		// The request may have reached Ophelia. The same idempotency key
		// answers the booking as it stands instead of ordering twice.
		log.Printf("ophelia: order transport: %v; replaying idempotency key", err)
		time.Sleep(2 * time.Second)
		status, r, err = o.do(ctx, http.MethodPost, "/v3/bookings", body, header)
		if err != nil {
			log.Printf("ophelia: order replay transport: %v", err)
			return Outcome{Status: StatusUnknown, Code: "transport", Message: "Lost contact with the checkout service after sending the order. Check for a confirmation email before ordering again."}
		}
	}
	if status == http.StatusOK && r.Status == "processing" && r.BookingID != "" {
		status, r = o.waitForBooking(ctx, r.BookingID)
	}
	if status == http.StatusAccepted && r.Status == "requires_action" && r.AttemptID != "" {
		// Nobody can answer the pause from the glasses; release the drive
		// instead of holding a browser until the pause times out.
		if _, _, err := o.do(ctx, http.MethodPost, "/v3/bookings/"+url.PathEscape(r.AttemptID)+"/abandon", map[string]any{}, ""); err != nil {
			log.Printf("ophelia: abandon %s: %v", r.AttemptID, err)
		}
	}
	return mapOrder(status, r)
}

func (o *opheliaCheckout) waitForBooking(ctx context.Context, bookingID string) (int, v3Response) {
	deadline := time.Now().Add(o.pollFor)
	var last v3Response
	lastStatus := http.StatusOK
	for time.Now().Before(deadline) {
		select {
		case <-ctx.Done():
			return lastStatus, last
		case <-time.After(o.poll):
		}
		status, r, err := o.do(ctx, http.MethodGet, "/v3/bookings/"+url.PathEscape(bookingID), nil, "")
		if err != nil {
			continue
		}
		lastStatus, last = status, r
		if r.Status != "processing" {
			return status, r
		}
	}
	return lastStatus, last
}

func (o *opheliaCheckout) do(ctx context.Context, method, path string, body any, scenario string) (int, v3Response, error) {
	var r v3Response
	var rd io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return 0, r, err
		}
		rd = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, o.baseURL+path, rd)
	if err != nil {
		return 0, r, err
	}
	req.Header.Set("Authorization", "Bearer "+o.apiKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Ophelia-Practice-Timing", o.timing)
	if scenario != "" {
		req.Header.Set("Ophelia-Practice-Scenario", scenario)
	}
	resp, err := o.client.Do(req)
	if err != nil {
		return 0, r, err
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return resp.StatusCode, r, err
	}
	if err := json.Unmarshal(raw, &r); err != nil {
		return resp.StatusCode, r, fmt.Errorf("decode HTTP %d answer: %w", resp.StatusCode, err)
	}
	return resp.StatusCode, r, nil
}
