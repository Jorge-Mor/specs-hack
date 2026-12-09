package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"io"
	"io/fs"
	"log"
	"net/http"
	"os"
	"regexp"
	"sync"
	"time"
)

const quoteTTL = 15 * time.Minute

// Ophelia's idempotency key alphabet, minus room for the server's prefix.
var keyPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,100}$`)

type server struct {
	catalog  Catalog
	checkout Checkout
	web      fs.FS
	logPath  string
	// tryon is the mirror; nil or keyless means unavailable.
	tryon *tryOn
	// identify is recognition; nil or keyless means unavailable. It also
	// keeps the products it found, so they can be quoted and tried on.
	identify *identifier

	logMu sync.Mutex

	mu     sync.Mutex
	quotes map[string]*quoteState
}

// quoteState is the server's record of what the wearer reviewed. Orders are
// placed against it, so the price ceiling never comes from the client.
type quoteState struct {
	quote   Quote
	expires time.Time
	// final is replayed for every later attempt: an order that may exist is
	// never sent again.
	final    *Outcome
	byKey    map[string]Outcome
	inflight map[string]chan struct{}
}

func newServer(c Catalog, co Checkout, web fs.FS, logPath string) *server {
	return &server{catalog: c, checkout: co, web: web, logPath: logPath, quotes: map[string]*quoteState{}}
}

func (s *server) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "checkout": s.checkout.Mode()})
	})
	mux.HandleFunc("GET /api/catalog", s.handleCatalog)
	mux.HandleFunc("POST /api/quote", s.handleQuote)
	mux.HandleFunc("POST /api/order", s.handleOrder)
	mux.HandleFunc("POST /api/events", s.handleEvent)
	mux.HandleFunc("POST /api/tryon", s.handleTryOn)
	mux.HandleFunc("POST /api/identify", s.handleIdentify)
	mux.HandleFunc("GET /api/image/{id}", s.handleImage)
	static := http.FileServerFS(s.web)
	mux.Handle("GET /", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		static.ServeHTTP(w, r)
	}))
	return mux
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func badRequest(w http.ResponseWriter, msg string) {
	writeJSON(w, http.StatusBadRequest, Outcome{Status: StatusFailed, Code: "bad_request", Message: msg})
}

func decodeBody(r *http.Request, v any) error {
	dec := json.NewDecoder(io.LimitReader(r.Body, 16<<10))
	dec.DisallowUnknownFields()
	return dec.Decode(v)
}

func (s *server) handleCatalog(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"dresses": s.catalog.Dresses,
		"things":  s.catalog.Things,
		"checkout": map[string]any{
			"mode":      s.checkout.Mode(),
			"label":     s.checkout.Label(),
			"scenarios": s.checkout.Scenarios(),
		},
		"tryon":    map[string]any{"enabled": s.tryon.enabled()},
		"identify": map[string]any{"enabled": s.identify.enabled()},
	})
}

func (s *server) handleQuote(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Dress          string `json:"dress"`
		Size           string `json:"size"`
		IdempotencyKey string `json:"idempotency_key"`
	}
	if err := decodeBody(r, &req); err != nil {
		badRequest(w, "Body must be {dress, size, idempotency_key}.")
		return
	}
	if !keyPattern.MatchString(req.IdempotencyKey) {
		badRequest(w, "idempotency_key must be 1-101 letters, digits, '.', '_' or '-', starting with a letter or digit.")
		return
	}
	dress, ok := s.product(req.Dress)
	if !ok {
		badRequest(w, "Unknown dress.")
		return
	}
	size, ok := dress.size(req.Size)
	if !ok {
		badRequest(w, "Unknown size.")
		return
	}
	if !size.Available {
		writeJSON(w, http.StatusOK, Outcome{Status: StatusSoldOut, Code: "out_of_stock", Message: "Size " + size.Label + " is sold out."})
		return
	}
	out := s.checkout.Quote(r.Context(), dress, size.Label, req.IdempotencyKey)
	if out.Status == StatusQuoted && out.Quote != nil {
		out.Quote.Dress = dress.ID
		out.Quote.ID = s.storeQuote(*out.Quote)
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *server) storeQuote(q Quote) string {
	id := "q_" + randomHex(8)
	q.ID = id
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	for k, v := range s.quotes {
		if now.After(v.expires) && len(v.inflight) == 0 {
			delete(s.quotes, k)
		}
	}
	s.quotes[id] = &quoteState{quote: q, expires: now.Add(quoteTTL), byKey: map[string]Outcome{}, inflight: map[string]chan struct{}{}}
	return id
}

func (s *server) handleOrder(w http.ResponseWriter, r *http.Request) {
	var req struct {
		QuoteID        string `json:"quote_id"`
		IdempotencyKey string `json:"idempotency_key"`
		Scenario       string `json:"scenario"`
	}
	if err := decodeBody(r, &req); err != nil {
		badRequest(w, "Body must be {quote_id, idempotency_key, scenario?}.")
		return
	}
	if !keyPattern.MatchString(req.IdempotencyKey) {
		badRequest(w, "idempotency_key must be 1-101 letters, digits, '.', '_' or '-', starting with a letter or digit.")
		return
	}
	if !hasScenario(s.checkout, req.Scenario) {
		badRequest(w, "Unknown scenario for this checkout mode.")
		return
	}

	s.mu.Lock()
	qs := s.quotes[req.QuoteID]
	switch {
	case qs == nil || (time.Now().After(qs.expires) && qs.final == nil):
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, Outcome{Status: StatusFailed, Code: "quote_expired", Message: "That price check expired. Nothing was ordered; review the order again."})
		return
	case qs.final != nil:
		out := *qs.final
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, out)
		return
	}
	if out, ok := qs.byKey[req.IdempotencyKey]; ok {
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, out)
		return
	}
	if done, ok := qs.inflight[req.IdempotencyKey]; ok {
		// The same attempt again (a client retry): answer it when it lands.
		s.mu.Unlock()
		select {
		case <-done:
		case <-r.Context().Done():
			return
		}
		s.mu.Lock()
		out := qs.byKey[req.IdempotencyKey]
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, out)
		return
	}
	if len(qs.inflight) > 0 {
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, Outcome{Status: StatusFailed, Code: "order_in_flight", Retryable: true, Message: "This order is already being placed."})
		return
	}
	done := make(chan struct{})
	qs.inflight[req.IdempotencyKey] = done
	quote := qs.quote
	s.mu.Unlock()

	// The order must finish even if the wearer's connection drops; its
	// answer is kept for a retry with the same key.
	out := s.checkout.Place(context.WithoutCancel(r.Context()), quote, req.IdempotencyKey, req.Scenario)

	s.mu.Lock()
	qs.byKey[req.IdempotencyKey] = out
	switch out.Status {
	case StatusConfirmed, StatusUnknown, StatusSoldOut:
		qs.final = &out
	}
	delete(qs.inflight, req.IdempotencyKey)
	close(done)
	s.mu.Unlock()
	writeJSON(w, http.StatusOK, out)
}

// handleEvent appends one rehearsal event (first grab, back discovered, …)
// to a JSONL file so sessions with new wearers can be compared later.
func (s *server) handleEvent(w http.ResponseWriter, r *http.Request) {
	var ev map[string]any
	if err := decodeBody(r, &ev); err != nil {
		badRequest(w, "Body must be a JSON object.")
		return
	}
	ev["received_at"] = time.Now().UTC().Format(time.RFC3339Nano)
	line, err := json.Marshal(ev)
	if err != nil {
		badRequest(w, "Event is not serializable.")
		return
	}
	s.logMu.Lock()
	defer s.logMu.Unlock()
	f, err := os.OpenFile(s.logPath, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		log.Printf("rehearsal log: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "log unavailable"})
		return
	}
	defer f.Close()
	if _, err := f.Write(append(line, '\n')); err != nil {
		log.Printf("rehearsal log: %v", err)
	}
	w.WriteHeader(http.StatusNoContent)
}

func randomHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}
