package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"strings"
	"time"
)

// The mirror: the wearer's photo and a dress's on-model studio photo go to
// FASHN's virtual try-on, which answers with the wearer in that dress.
// Docs: https://docs.fashn.ai (API v1, model tryon-v1.6).

const (
	tryOnMaxBody    = 12 << 20 // the wearer's photo and maybe a garment cut-out as data URIs
	tryOnMaxResult  = 20 << 20 // a downloaded result image
	tryOnConcurrent = 2        // FASHN allows 6; two keeps the demo's credits predictable
)

type tryOnConfig struct {
	APIKey  string
	BaseURL string
	// Poll is how often a running prediction is checked; Timeout bounds the
	// whole try-on.
	Poll    time.Duration
	Timeout time.Duration
	Client  *http.Client
}

type tryOn struct {
	cfg   tryOnConfig
	slots chan struct{}
}

func newTryOn(cfg tryOnConfig) *tryOn {
	if cfg.BaseURL == "" {
		cfg.BaseURL = "https://api.fashn.ai"
	}
	cfg.BaseURL = strings.TrimRight(cfg.BaseURL, "/")
	if cfg.Poll <= 0 {
		cfg.Poll = time.Second
	}
	if cfg.Timeout <= 0 {
		cfg.Timeout = 90 * time.Second
	}
	if cfg.Client == nil {
		cfg.Client = &http.Client{Timeout: 30 * time.Second}
	}
	return &tryOn{cfg: cfg, slots: make(chan struct{}, tryOnConcurrent)}
}

// enabled is false for a nil mirror or one without a key.
func (t *tryOn) enabled() bool { return t != nil && t.cfg.APIKey != "" }

// tryOnResult is one /api/tryon answer; see json for the fields each status
// carries.
type tryOnResult struct {
	Status    string // done | unavailable | failed
	Dress     string
	Image     string
	Seconds   float64
	Code      string
	Message   string
	Retryable bool
}

func (r tryOnResult) json() map[string]any {
	switch r.Status {
	case "done":
		return map[string]any{"status": r.Status, "dress": r.Dress, "image": r.Image, "seconds": r.Seconds}
	case "failed":
		return map[string]any{"status": r.Status, "code": r.Code, "message": r.Message, "retryable": r.Retryable}
	default:
		return map[string]any{"status": r.Status, "message": r.Message}
	}
}

var tryOnUnavailable = tryOnResult{Status: "unavailable", Message: "The mirror needs a FASHN_API_KEY on the server."}

func tryOnFailed(code, msg string, retryable bool) tryOnResult {
	return tryOnResult{Status: "failed", Code: code, Message: msg, Retryable: retryable}
}

// validPhoto accepts a base64 JPEG or PNG data URI, checked without copying
// the decoded image.
func validPhoto(photo string) bool {
	var payload string
	switch {
	case strings.HasPrefix(photo, "data:image/jpeg;base64,"):
		payload = photo[len("data:image/jpeg;base64,"):]
	case strings.HasPrefix(photo, "data:image/png;base64,"):
		payload = photo[len("data:image/png;base64,"):]
	default:
		return false
	}
	if payload == "" {
		return false
	}
	_, err := io.Copy(io.Discard, base64.NewDecoder(base64.StdEncoding, strings.NewReader(payload)))
	return err == nil
}

// garment is what FASHN puts on the wearer: an image (URL or data URI) and
// how to read it.
type garment struct {
	Image     string
	Category  string // tops | bottoms | one-pieces | auto
	PhotoType string // model | flat-lay | auto
}

// fashnCategory maps a recognised kind to FASHN's category.
var fashnCategory = map[string]string{"top": "tops", "bottom": "bottoms", "one-piece": "one-pieces"}

func (s *server) handleTryOn(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Dress   string `json:"dress"`
		Garment string `json:"garment"`
		Photo   string `json:"photo"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, tryOnMaxBody))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			badRequest(w, fmt.Sprintf("The photos are too large; send at most %d MB.", tryOnMaxBody>>20))
			return
		}
		badRequest(w, "Body must be {dress or garment, photo}.")
		return
	}
	if (req.Dress == "") == (req.Garment == "") {
		badRequest(w, "Body must be {dress or garment, photo}: send exactly one of dress and garment.")
		return
	}
	var g garment
	if req.Dress != "" {
		if dress, ok := s.catalog.dress(req.Dress); ok {
			// Catalog dresses are studio photos of the dress on a model.
			g = garment{Image: dress.Photos.Front, Category: "one-pieces", PhotoType: "model"}
		} else if e, ok := s.identify.lookup(req.Dress); ok {
			cat, ok := fashnCategory[e.kind]
			if !ok {
				cat = "auto"
			}
			g = garment{Image: e.product.Photos.Front, Category: cat, PhotoType: "auto"}
		} else {
			badRequest(w, "Unknown dress.")
			return
		}
	} else {
		if !validPhoto(req.Garment) {
			badRequest(w, "garment must be a data:image/jpeg;base64, or data:image/png;base64, URI.")
			return
		}
		g = garment{Image: req.Garment, Category: "auto", PhotoType: "auto"}
	}
	if !validPhoto(req.Photo) {
		badRequest(w, "photo must be a data:image/jpeg;base64, or data:image/png;base64, URI.")
		return
	}
	if !s.tryon.enabled() {
		writeJSON(w, http.StatusOK, tryOnUnavailable.json())
		return
	}
	name := req.Dress
	if name == "" {
		name = "garment"
	}
	start := time.Now()
	out := s.tryon.run(r.Context(), g, req.Photo)
	secs := math.Round(time.Since(start).Seconds()*10) / 10
	if out.Status == "done" {
		out.Dress = req.Dress
		out.Seconds = secs
		log.Printf("tryon %s: done %.1fs", name, secs)
	} else {
		log.Printf("tryon %s: %s %.1fs", name, out.Code, secs)
	}
	writeJSON(w, http.StatusOK, out.json())
}

// run dresses the person in photo (a data URI) in the garment. The photo is
// never logged or kept.
func (t *tryOn) run(ctx context.Context, g garment, photo string) tryOnResult {
	select {
	case t.slots <- struct{}{}:
		defer func() { <-t.slots }()
	default:
		return tryOnFailed("busy", "The mirror is already dressing two people. Try again in a few seconds.", true)
	}

	parent := ctx
	ctx, cancel := context.WithTimeout(ctx, t.cfg.Timeout)
	defer cancel()
	// Any failure caused by the deadline is a timeout, whatever call hit it;
	// a wearer who hung up gets no answer anyway.
	stopped := func(r tryOnResult) tryOnResult {
		if parent.Err() != nil {
			return tryOnFailed("canceled", "The request was canceled.", true)
		}
		if ctx.Err() != nil {
			return tryOnFailed("timeout", fmt.Sprintf("The mirror took longer than %.0f seconds. Try again.", t.cfg.Timeout.Seconds()), true)
		}
		return r
	}

	body, err := json.Marshal(map[string]any{
		"model_name": "tryon-v1.6",
		"inputs": map[string]any{
			"model_image":        photo,
			"garment_image":      g.Image,
			"category":           g.Category,
			"garment_photo_type": g.PhotoType,
			"mode":               "balanced",
			"output_format":      "jpeg",
			"return_base64":      true,
			"num_samples":        1,
		},
	})
	if err != nil {
		return tryOnFailed("fashn_error", "Could not build the try-on request.", false)
	}
	var started struct {
		ID    string `json:"id"`
		Error any    `json:"error"`
	}
	if res := t.call(ctx, http.MethodPost, "/v1/run", body, &started); res != nil {
		return stopped(*res)
	}
	if started.ID == "" || started.Error != nil {
		return tryOnFailed("fashn_error", "The try-on service did not start the try-on.", true)
	}

	timer := time.NewTimer(t.cfg.Poll)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return stopped(tryOnResult{})
		case <-timer.C:
		}
		var st struct {
			Status string   `json:"status"`
			Output []string `json:"output"`
			Error  *struct {
				Name    string `json:"name"`
				Message string `json:"message"`
			} `json:"error"`
		}
		res := t.call(ctx, http.MethodGet, "/v1/status/"+started.ID, nil, &st)
		switch {
		case res != nil && (res.Code == "fashn_auth" || ctx.Err() != nil):
			return stopped(*res)
		case res != nil:
			// A dropped poll or a status rate limit: the prediction is
			// still running, so ask again.
		case st.Status == "completed":
			if len(st.Output) == 0 {
				return tryOnFailed("fashn_error", "The try-on service finished without a photo.", true)
			}
			img, res := t.dataURI(ctx, st.Output[0])
			if res != nil {
				return stopped(*res)
			}
			return tryOnResult{Status: "done", Image: img}
		case st.Status == "failed":
			if st.Error != nil && st.Error.Name == "PoseError" {
				return tryOnFailed("no_pose", "The mirror couldn't find your body in the photo. Step back so it shows you from head to knees, then take another photo.", false)
			}
			msg, retry := "The try-on failed.", false
			if st.Error != nil {
				if st.Error.Message != "" {
					msg = "The try-on failed: " + st.Error.Message
				}
				retry = st.Error.Name == "PipelineError" || st.Error.Name == "ThirdPartyError"
			}
			return tryOnFailed("fashn_error", msg, retry)
		}
		timer.Reset(t.cfg.Poll)
	}
}

// call sends one API request and decodes a 2xx answer into v; anything else
// comes back as a failed result.
func (t *tryOn) call(ctx context.Context, method, path string, body []byte, v any) *tryOnResult {
	var rd io.Reader
	if body != nil {
		rd = bytes.NewReader(body)
	}
	req, err := http.NewRequestWithContext(ctx, method, t.cfg.BaseURL+path, rd)
	if err != nil {
		r := tryOnFailed("fashn_error", "Could not reach the try-on service.", false)
		return &r
	}
	req.Header.Set("Authorization", "Bearer "+t.cfg.APIKey)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := t.cfg.Client.Do(req)
	if err != nil {
		r := tryOnFailed("fashn_error", "Could not reach the try-on service.", true)
		return &r
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, tryOnMaxResult))
	if err != nil {
		r := tryOnFailed("fashn_error", "The try-on service's answer was cut off.", true)
		return &r
	}
	var r tryOnResult
	switch {
	case resp.StatusCode >= 200 && resp.StatusCode < 300:
		if err := json.Unmarshal(raw, v); err != nil {
			r = tryOnFailed("fashn_error", "The try-on service answered with something unreadable.", true)
			return &r
		}
		return nil
	case resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden:
		r = tryOnFailed("fashn_auth", "The try-on service refused the server's FASHN_API_KEY.", false)
	case resp.StatusCode == http.StatusTooManyRequests:
		r = tryOnFailed("fashn_limit", "The try-on service is busy. Try again in a moment.", true)
	default:
		var apiErr struct {
			Error   string `json:"error"`
			Message string `json:"message"`
		}
		_ = json.Unmarshal(raw, &apiErr)
		msg := fmt.Sprintf("The try-on service answered HTTP %d.", resp.StatusCode)
		if apiErr.Message != "" {
			msg = "The try-on service refused: " + apiErr.Message
		}
		r = tryOnFailed("fashn_error", msg, resp.StatusCode >= 500)
	}
	return &r
}

// dataURI returns an output as a data URI, downloading it when FASHN gave a
// URL, so clients only ever handle data URIs.
func (t *tryOn) dataURI(ctx context.Context, out string) (string, *tryOnResult) {
	if strings.HasPrefix(out, "data:image/") {
		return out, nil
	}
	fail := func(msg string) (string, *tryOnResult) {
		r := tryOnFailed("fashn_error", msg, true)
		return "", &r
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, out, nil)
	if err != nil {
		return fail("The try-on service returned an unusable photo link.")
	}
	resp, err := t.cfg.Client.Do(req)
	if err != nil {
		return fail("Could not download the try-on photo.")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fail(fmt.Sprintf("Downloading the try-on photo answered HTTP %d.", resp.StatusCode))
	}
	img, err := io.ReadAll(io.LimitReader(resp.Body, tryOnMaxResult+1))
	if err != nil || len(img) == 0 || len(img) > tryOnMaxResult {
		return fail("Could not download the try-on photo.")
	}
	mime := "image/jpeg"
	if ct := resp.Header.Get("Content-Type"); strings.HasPrefix(ct, "image/") {
		mime, _, _ = strings.Cut(ct, ";")
	}
	return "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(img), nil
}
