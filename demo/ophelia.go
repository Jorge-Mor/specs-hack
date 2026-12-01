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
	"slices"
	"strings"
	"sync"
	"time"
)

// practiceHost is the only site this demo will order on. Ophelia answers it
// itself: nothing is bought or charged. Any other host is a real store, and
// the demo only ever rehearses (`begin`) there: no card is typed, nothing is
// pressed that could buy.
const practiceHost = "opheliapractice.com"

// The practice item's own price is in USD; orders placed on it in store mode
// carry this ceiling instead of the real store's total.
const practiceCeilingUSD = 200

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

type opheliaConfig struct {
	BaseURL string
	APIKey  string
	// Store mode reads each dress's total off its own product page
	// (Product.URL) on the real store. Otherwise every dress is quoted with
	// the practice item at QuoteURL.
	Store    bool
	Dresses  []Product // store mode: the catalog, warmed by Warm
	QuoteURL string    // practice mode: practice item the total is read from
	OrderURL string    // product page orders are placed on: always the practice shop
	Timing   string    // practice shop pacing: live, fast or instant
	Customer Customer
	// Store quotes take about a minute, so they are kept for QuoteTTL and,
	// with Refresh set, read again in the background before they expire.
	QuoteTTL time.Duration
	Refresh  time.Duration
}

// warmDrives caps the store drives Warm runs at once.
const warmDrives = 2

type opheliaCheckout struct {
	opheliaConfig
	storeHosts string // store mode: the stores the dresses are read from
	client     *http.Client
	poll       time.Duration
	pollFor    time.Duration

	mu       sync.Mutex
	cache    map[quoteKey]cachedQuote
	inflight map[quoteKey]chan struct{}
}

// quoteKey identifies one store read: dresses share sizes but not totals.
type quoteKey struct {
	dress, size string
}

type cachedQuote struct {
	out Outcome
	at  time.Time
}

// storePage returns the host of the product page a dress is quoted on in
// store mode.
func storePage(p Product) (string, error) {
	u, err := url.Parse(p.URL)
	if err != nil || u.Scheme != "https" || u.Hostname() == "" {
		return "", fmt.Errorf("dress %q needs an https url for CHECKOUT=store, got %q", p.ID, p.URL)
	}
	return u.Hostname(), nil
}

func newOpheliaCheckout(cfg opheliaConfig) (*opheliaCheckout, error) {
	if cfg.APIKey == "" {
		return nil, errors.New("this checkout needs OPHELIA_API_KEY")
	}
	order, err := url.Parse(cfg.OrderURL)
	if err != nil || order.Scheme != "https" || order.Hostname() != practiceHost {
		return nil, fmt.Errorf("order URL %q must be on %s: this demo never orders on a real store", cfg.OrderURL, practiceHost)
	}
	var hosts []string
	if cfg.Store {
		for _, p := range cfg.Dresses {
			host, err := storePage(p)
			if err != nil {
				return nil, err
			}
			if !slices.Contains(hosts, host) {
				hosts = append(hosts, host)
			}
		}
	} else {
		quote, err := url.Parse(cfg.QuoteURL)
		if err != nil || quote.Scheme != "https" || quote.Hostname() != practiceHost {
			return nil, fmt.Errorf("practice quote URL must be an https URL on %s, got %q; a real store is CHECKOUT=store", practiceHost, cfg.QuoteURL)
		}
	}
	switch cfg.Timing {
	case "live", "fast", "instant":
	default:
		return nil, fmt.Errorf("OPHELIA_PRACTICE_TIMING must be live, fast or instant, got %q", cfg.Timing)
	}
	cfg.BaseURL = strings.TrimRight(cfg.BaseURL, "/")
	return &opheliaCheckout{
		opheliaConfig: cfg,
		storeHosts:    strings.Join(hosts, ", "),
		// A completing practice booking takes ~75 s at live timing and up to
		// 220 s under the slow scenario; a real store's checkout ~50 s.
		client:   &http.Client{Timeout: 5 * time.Minute},
		poll:     3 * time.Second,
		pollFor:  5 * time.Minute,
		cache:    map[quoteKey]cachedQuote{},
		inflight: map[quoteKey]chan struct{}{},
	}, nil
}

func (o *opheliaCheckout) Mode() string {
	if o.Store {
		return "store"
	}
	return "practice"
}

func (o *opheliaCheckout) Label() string {
	if o.Store {
		return "Total from " + o.storeHosts + " · practice order, nothing charged"
	}
	return "Ophelia v3 · practice shop"
}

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

// Quote reads the total the store's own checkout shows for one dress in this
// size, stopping at the payment step (`begin`): nothing is bought.
func (o *opheliaCheckout) Quote(ctx context.Context, p Product, size, idempotencyKey string) Outcome {
	if !o.Store {
		return o.readQuote(ctx, o.QuoteURL, size, "specs-q-"+idempotencyKey)
	}
	return o.cachedQuote(ctx, p, size)
}

// cachedQuote serves a store total read within QuoteTTL, or reads it now.
// Concurrent requests for one dress and size share a single drive.
func (o *opheliaCheckout) cachedQuote(ctx context.Context, p Product, size string) Outcome {
	key := quoteKey{p.ID, size}
	for {
		o.mu.Lock()
		if c, ok := o.cache[key]; ok && time.Since(c.at) < o.QuoteTTL {
			o.mu.Unlock()
			return c.out.copy()
		}
		wait, busy := o.inflight[key]
		o.mu.Unlock()
		if !busy {
			if out, ran := o.fetch(ctx, p, size); ran {
				return out
			}
			continue // another request started a drive first: wait for it
		}
		select {
		case <-wait:
			// Loop: read what the other drive cached. If it failed, try again.
		case <-ctx.Done():
			return Outcome{Status: StatusFailed, Code: "canceled", Retryable: true, Message: "Request canceled. Nothing was ordered."}
		}
	}
}

// fetch reads the store total for dress p in size and caches it, unless a
// drive for that dress and size is already running (ran is false). The older
// cached total keeps being served meanwhile.
func (o *opheliaCheckout) fetch(ctx context.Context, p Product, size string) (out Outcome, ran bool) {
	key := quoteKey{p.ID, size}
	o.mu.Lock()
	if _, busy := o.inflight[key]; busy {
		o.mu.Unlock()
		return Outcome{}, false
	}
	done := make(chan struct{})
	o.inflight[key] = done
	o.mu.Unlock()
	// The drive warms the cache for everyone, so it outlives this request.
	out = o.readQuote(context.WithoutCancel(ctx), p.URL, size, fmt.Sprintf("specs-sq-%s-%s-%d", p.ID, size, time.Now().UnixNano()))
	o.mu.Lock()
	if out.Status == StatusQuoted || out.Status == StatusSoldOut {
		o.cache[key] = cachedQuote{out: out.copy(), at: time.Now()}
	}
	delete(o.inflight, key)
	close(done)
	o.mu.Unlock()
	return out, true
}

// Warm reads the store total for every available size of every dress now,
// at most warmDrives at a time, and, with Refresh set, again every Refresh,
// so a wearer choosing a size doesn't wait a minute for it.
func (o *opheliaCheckout) Warm(ctx context.Context) {
	if !o.Store {
		return
	}
	type item struct {
		dress Product
		size  string
	}
	var items []item
	for _, p := range o.Dresses {
		for _, s := range p.Sizes {
			if s.Available {
				items = append(items, item{p, s.Label})
			}
		}
	}
	if len(items) == 0 {
		return
	}
	for {
		slots := make(chan struct{}, warmDrives)
		var wg sync.WaitGroup
		for _, it := range items {
			select {
			case slots <- struct{}{}:
			case <-ctx.Done():
				wg.Wait()
				return
			}
			wg.Add(1)
			go func() {
				defer wg.Done()
				defer func() { <-slots }()
				if out, ran := o.fetch(ctx, it.dress, it.size); ran {
					log.Printf("store quote %s %s: %s %s", it.dress.ID, it.size, out.Status, quoteSummary(out))
				}
			}()
		}
		wg.Wait()
		if o.Refresh <= 0 {
			return
		}
		select {
		case <-time.After(o.Refresh):
		case <-ctx.Done():
			return
		}
	}
}

func quoteSummary(out Outcome) string {
	if out.Quote == nil {
		return out.Code
	}
	return out.Quote.TotalText
}

func (out Outcome) copy() Outcome {
	if out.Quote != nil {
		q := *out.Quote
		q.Lines = append([]Line(nil), q.Lines...)
		out.Quote = &q
	}
	return out
}

// readQuote rehearses the checkout of the product page at pageURL in size.
func (o *opheliaCheckout) readQuote(ctx context.Context, pageURL, size, key string) Outcome {
	body := map[string]any{
		"url":             pageURL,
		"idempotency_key": key,
		"quantity":        1,
		"selections":      map[string]string{"size": size},
	}
	if !o.Store {
		body["customer"] = o.Customer
		body["authorize"] = map[string]any{"max_commitment": "begin", "fill_identity": true}
	} else {
		// On a real store, type only a name and the venue's address: no
		// email or phone that the store could keep.
		body["customer"] = map[string]any{"name": o.Customer.Name, "address": o.Customer.Address}
		body["authorize"] = map[string]any{"max_commitment": "begin", "fill_identity": false}
	}
	status, r, err := o.do(ctx, http.MethodPost, "/v3/bookings", body, "")
	if err != nil {
		log.Printf("ophelia: quote transport: %v", err)
		return Outcome{Status: StatusFailed, Code: "transport", Retryable: true, Message: "Couldn't reach the checkout service. Nothing was ordered."}
	}
	out := mapQuote(status, r, size)
	if out.Quote != nil && o.Store {
		if u, err := url.Parse(pageURL); err == nil {
			out.Quote.StoreHost = u.Hostname()
		}
		out.Quote.StoreCheckedAt = time.Now().UTC().Format(time.RFC3339)
	}
	return out
}

// Place orders on the practice shop. In store mode the reviewed total is the
// real store's, so the practice item carries its own ceiling and the answer
// is reported with the reviewed total, marked as practice.
func (o *opheliaCheckout) Place(ctx context.Context, q Quote, idempotencyKey, scenario string) Outcome {
	card, ok := practiceCards[scenario]
	if !ok {
		card = practiceCards["success"]
	}
	header := ""
	if scenario == "blocked" {
		header = "blocked"
	}
	c := o.Customer
	body := map[string]any{
		"url":             o.OrderURL,
		"idempotency_key": "specs-o-" + idempotencyKey,
		"quantity":        1,
		"selections":      map[string]string{"size": q.Size},
		"customer":        c,
		"card": map[string]string{
			"number": card, "exp": "12/30", "cvv": "123", "name": c.Name,
			"street_address": c.Address.Street, "city": c.Address.City,
			"state": c.Address.State, "postal_code": c.Address.ZipCode,
			"country": c.Address.Country,
		},
	}
	if !o.Store {
		// The ceiling is the total the wearer reviewed, so a higher store
		// total is refused before the order button (409 over_max_total).
		body["authorize"] = map[string]any{"fill_identity": true, "max_total": q.Total, "currency": q.Currency}
	} else {
		body["authorize"] = map[string]any{"fill_identity": true, "max_total": practiceCeilingUSD, "currency": "USD"}
	}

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
	out := mapOrder(status, r)
	if o.Store && out.Order != nil {
		out.Order.Practice = true
		out.Order.Total = q.Total
		out.Order.Currency = q.Currency
		out.Order.TotalText = formatMoney(q.Total, q.Currency)
	}
	return out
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
	req, err := http.NewRequestWithContext(ctx, method, o.BaseURL+path, rd)
	if err != nil {
		return 0, r, err
	}
	req.Header.Set("Authorization", "Bearer "+o.APIKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Ophelia-Practice-Timing", o.Timing)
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
