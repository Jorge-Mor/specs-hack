package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func decodeV3(t *testing.T, raw string) v3Response {
	t.Helper()
	var r v3Response
	if err := json.Unmarshal([]byte(raw), &r); err != nil {
		t.Fatal(err)
	}
	return r
}

// An order that may exist must never be reported as retryable or as
// "nothing ordered"; refusals before the press must not block a retry.
func TestMapOrder(t *testing.T) {
	cases := []struct {
		name      string
		http      int
		body      string
		status    string
		retryable bool
	}{
		{"confirmed", 200, `{"status":"succeeded","booking_id":"bk_1","confirmation_number":"PX-1","confirmation":{"order_number":"PX-1","total":"$64.00","total_amount":64,"currency":"USD"},"amount_cents":6400,"currency":"USD"}`, StatusConfirmed, false},
		{"succeeded without number", 200, `{"status":"succeeded","booking_id":"bk_1"}`, StatusUnknown, false},
		{"still processing", 200, `{"status":"processing","booking_id":"bk_1"}`, StatusUnknown, false},
		{"declined", 409, `{"status":"failed","error_code":"card_declined","error":"declined"}`, StatusDeclined, false},
		{"lost after press", 409, `{"status":"failed","error_code":"transaction_status_unknown"}`, StatusUnknown, false},
		{"otp not confirmed", 409, `{"status":"failed","error_code":"not_confirmed_after_otp"}`, StatusUnknown, false},
		{"unlisted 409", 409, `{"status":"failed","error_code":"something_new"}`, StatusUnknown, false},
		{"out of stock", 409, `{"status":"failed","error_code":"out_of_stock"}`, StatusSoldOut, false},
		{"over ceiling", 409, `{"status":"failed","error_code":"over_max_total"}`, StatusPriceChanged, false},
		{"refused before press", 409, `{"status":"failed","error_code":"booking_error"}`, StatusFailed, false},
		{"bot wall", 503, `{"status":"failed","error_code":"bot_wall_blocked","failure_class":"retryable_elsewhere"}`, StatusFailed, true},
		{"rate limited", 429, `{"error":"rate_limited","retry_after_seconds":30}`, StatusFailed, true},
		{"bad key", 401, `{"error":"unauthorized"}`, StatusFailed, false},
		{"paused", 202, `{"status":"requires_action","attempt_id":"att_1","challenge_type":"otp"}`, StatusFailed, false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			out := mapOrder(c.http, decodeV3(t, c.body))
			if out.Status != c.status || out.Retryable != c.retryable {
				t.Fatalf("got %s retryable=%v (%s), want %s retryable=%v", out.Status, out.Retryable, out.Code, c.status, c.retryable)
			}
		})
	}
	out := mapOrder(200, decodeV3(t, cases[0].body))
	if out.Order.Number != "PX-1" || out.Order.Total != 64 || out.Order.Currency != "USD" {
		t.Fatalf("order fields: %+v", out.Order)
	}
}

func TestMapQuote(t *testing.T) {
	quoted := `{"status":"succeeded","booking_id":"bk_9","booking":{"purchase":{"quote":{"breakdown":{"currency":"USD","shipping":0,"subtotal":64,"tax":0,"total":64},"currency":"USD","final":true,"lines":[{"line_total":64,"name":"Practice Day Pack","quantity":1,"unit_price":64}],"total":"Total $64.00","total_amount":64}}}}`
	out := mapQuote(200, decodeV3(t, quoted), "S")
	if out.Status != StatusQuoted || out.Quote.Total != 64 || out.Quote.Size != "S" || len(out.Quote.Lines) != 1 {
		t.Fatalf("quote: %+v", out)
	}
	alert := `{"status":"succeeded","booking":{"ALERT_BOOKING_CREATED":true}}`
	if got := mapQuote(200, decodeV3(t, alert), "S").Status; got != StatusUnknown {
		t.Fatalf("begin landing on a confirmation must be unknown, got %s", got)
	}
	noTotal := `{"status":"succeeded","booking":{"purchase":{}}}`
	if got := mapQuote(200, decodeV3(t, noTotal), "S"); got.Status != StatusFailed || !got.Retryable {
		t.Fatalf("missing total: %+v", got)
	}
}

// countingCheckout records calls and returns a fixed order outcome.
type countingCheckout struct {
	quotes, places atomic.Int32
	placeOutcome   Outcome
}

func (c *countingCheckout) Mode() string          { return "test" }
func (c *countingCheckout) Label() string         { return "test" }
func (c *countingCheckout) Scenarios() []Scenario { return []Scenario{{"success", "ok"}} }
func (c *countingCheckout) Quote(_ context.Context, size, _ string) Outcome {
	c.quotes.Add(1)
	return Outcome{Status: StatusQuoted, Quote: &Quote{Size: size, Total: 240, Currency: "EUR"}}
}
func (c *countingCheckout) Place(context.Context, Quote, string, string) Outcome {
	c.places.Add(1)
	return c.placeOutcome
}

func post(t *testing.T, h http.Handler, path, body string) Outcome {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path, strings.NewReader(body)))
	var out Outcome
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("%s: %v: %s", path, err, rec.Body.String())
	}
	return out
}

func testProduct(t *testing.T) Product {
	p, err := parseProduct(productJSON)
	if err != nil {
		t.Fatal(err)
	}
	return p
}

func TestSoldOutSizeNeverReachesTheStore(t *testing.T) {
	c := &countingCheckout{}
	h := newServer(testProduct(t), c, nil, t.TempDir()+"/log").routes()
	out := post(t, h, "/api/quote", `{"size":"M","idempotency_key":"k1"}`)
	if out.Status != StatusSoldOut || c.quotes.Load() != 0 {
		t.Fatalf("got %s with %d store calls", out.Status, c.quotes.Load())
	}
}

// After an outcome that may hide a placed order, the same quote is never
// sent to the store again, whatever key the client uses.
func TestUnknownOrderIsNeverRetried(t *testing.T) {
	c := &countingCheckout{placeOutcome: Outcome{Status: StatusUnknown, Code: "transaction_status_unknown"}}
	h := newServer(testProduct(t), c, nil, t.TempDir()+"/log").routes()
	q := post(t, h, "/api/quote", `{"size":"S","idempotency_key":"k1"}`)
	if q.Status != StatusQuoted {
		t.Fatalf("quote: %+v", q)
	}
	body := `{"quote_id":"` + q.Quote.ID + `","idempotency_key":"o1"}`
	if out := post(t, h, "/api/order", body); out.Status != StatusUnknown {
		t.Fatalf("first order: %+v", out)
	}
	again := `{"quote_id":"` + q.Quote.ID + `","idempotency_key":"o2"}`
	if out := post(t, h, "/api/order", again); out.Status != StatusUnknown {
		t.Fatalf("second order: %+v", out)
	}
	if n := c.places.Load(); n != 1 {
		t.Fatalf("store saw %d order attempts, want 1", n)
	}
}

func TestDeclinedOrderCanBeRetriedWithANewKey(t *testing.T) {
	c := &countingCheckout{placeOutcome: Outcome{Status: StatusDeclined, Code: "card_declined"}}
	h := newServer(testProduct(t), c, nil, t.TempDir()+"/log").routes()
	q := post(t, h, "/api/quote", `{"size":"S","idempotency_key":"k1"}`)
	post(t, h, "/api/order", `{"quote_id":"`+q.Quote.ID+`","idempotency_key":"o1"}`)
	// Same key: the stored answer, no new attempt.
	post(t, h, "/api/order", `{"quote_id":"`+q.Quote.ID+`","idempotency_key":"o1"}`)
	if n := c.places.Load(); n != 1 {
		t.Fatalf("same key reached the store %d times", n)
	}
	post(t, h, "/api/order", `{"quote_id":"`+q.Quote.ID+`","idempotency_key":"o2"}`)
	if n := c.places.Load(); n != 2 {
		t.Fatalf("new key after a decline: %d attempts, want 2", n)
	}
}

func TestExpiredQuoteIsRefused(t *testing.T) {
	c := &countingCheckout{placeOutcome: Outcome{Status: StatusConfirmed}}
	s := newServer(testProduct(t), c, nil, t.TempDir()+"/log")
	h := s.routes()
	q := post(t, h, "/api/quote", `{"size":"S","idempotency_key":"k1"}`)
	s.mu.Lock()
	s.quotes[q.Quote.ID].expires = time.Now().Add(-time.Second)
	s.mu.Unlock()
	out := post(t, h, "/api/order", `{"quote_id":"`+q.Quote.ID+`","idempotency_key":"o1"}`)
	if out.Code != "quote_expired" || c.places.Load() != 0 {
		t.Fatalf("got %+v with %d attempts", out, c.places.Load())
	}
}

// fakeOphelia answers v3 bookings: a `begin` gets the store's quote after a
// short drive, a commit gets a practice confirmation.
func fakeOphelia(t *testing.T, begins, commits *atomic.Int32, commitBodies chan<- map[string]any) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Errorf("decode: %v", err)
		}
		auth, _ := body["authorize"].(map[string]any)
		if auth["max_commitment"] == "begin" {
			begins.Add(1)
			time.Sleep(100 * time.Millisecond)
			w.Write([]byte(`{"status":"succeeded","booking_id":"bk_q","booking":{"purchase":{"quote":{"breakdown":{"subtotal":615,"total":615},"currency":"EUR","final":false,"lines":[{"line_total":615,"name":"SOFIA DRESS","quantity":1,"unit_price":615}],"total":"Pay now €615.00","total_amount":615}}}}`))
			return
		}
		commits.Add(1)
		commitBodies <- body
		w.Write([]byte(`{"status":"succeeded","booking_id":"bk_o","confirmation_number":"PX-1","confirmation":{"order_number":"PX-1","total":"$64.00","total_amount":64,"currency":"USD"},"currency":"USD"}`))
	}))
	t.Cleanup(srv.Close)
	return srv
}

func storeCheckout(t *testing.T, base string) *opheliaCheckout {
	t.Helper()
	o, err := newOpheliaCheckout(opheliaConfig{
		BaseURL: base, APIKey: "oph_test_x", Timing: "instant", QuoteTTL: time.Hour,
		QuoteURL: "https://dvfbelgium.com/en/products/sofia-dress-1",
		OrderURL: "https://opheliapractice.com/shop/practice-day-pack",
	})
	if err != nil {
		t.Fatal(err)
	}
	return o
}

// Each store quote is a real browser drive on the store: wearers choosing
// the same size at once, or again later, must not start more of them.
func TestStoreQuotesShareOneDrive(t *testing.T) {
	var begins, commits atomic.Int32
	o := storeCheckout(t, fakeOphelia(t, &begins, &commits, make(chan map[string]any, 1)).URL)
	var wg sync.WaitGroup
	outs := make([]Outcome, 5)
	for i := range outs {
		wg.Add(1)
		go func() {
			defer wg.Done()
			outs[i] = o.Quote(context.Background(), "S", "k")
		}()
	}
	wg.Wait()
	o.Quote(context.Background(), "S", "k2")
	if n := begins.Load(); n != 1 {
		t.Fatalf("%d store drives for one size, want 1", n)
	}
	for _, out := range outs {
		if out.Status != StatusQuoted || out.Quote.Total != 615 || out.Quote.StoreHost != "dvfbelgium.com" {
			t.Fatalf("quote: %+v", out)
		}
	}
}

// In store mode the order goes to the practice shop with its own ceiling,
// and is reported with the store's total, marked as practice.
func TestStoreModeOrdersOnPracticeShop(t *testing.T) {
	var begins, commits atomic.Int32
	bodies := make(chan map[string]any, 1)
	o := storeCheckout(t, fakeOphelia(t, &begins, &commits, bodies).URL)
	q := o.Quote(context.Background(), "S", "k").Quote
	out := o.Place(context.Background(), *q, "o1", "")
	body := <-bodies
	auth := body["authorize"].(map[string]any)
	if body["url"] != "https://opheliapractice.com/shop/practice-day-pack" || auth["currency"] != "USD" {
		t.Fatalf("order went to %v with %v", body["url"], auth)
	}
	if out.Status != StatusConfirmed || !out.Order.Practice || out.Order.Total != 615 || out.Order.Currency != "EUR" {
		t.Fatalf("order: %+v", out.Order)
	}
}

func TestOrdersNeverGoToARealStore(t *testing.T) {
	_, err := newOpheliaCheckout(opheliaConfig{
		APIKey: "oph_test_x", Timing: "fast",
		QuoteURL: "https://dvfbelgium.com/en/products/sofia-dress-1",
		OrderURL: "https://dvfbelgium.com/en/products/sofia-dress-1",
	})
	if err == nil {
		t.Fatal("an order URL on a real store was accepted")
	}
}
