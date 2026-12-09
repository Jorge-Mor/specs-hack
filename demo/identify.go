package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"log"
	"math"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
	"unicode/utf8"
)

// Recognition: the camera's photo of a garment goes to Google Cloud Vision
// (Web Detection), the shop pages it finds are read for product data, and
// what turns out to be on sale becomes buyable like a catalog dress.
// Docs: https://cloud.google.com/vision/docs/detecting-web

const (
	identifyMaxBody    = 8 << 20 // the photo and its cut-out as data URIs
	identifyConcurrent = 3
	identifyMaxItems   = 6
	identifyMaxPages   = 12 // candidate pages per hop
	identifySimilar    = 4  // visually similar images sent to hop 2
	identifyFetches    = 8  // shop pages read at once
	pageTimeout        = 5 * time.Second
	pageMaxBody        = 2 << 20
	pageMaxRedirects   = 3
	foundTTL           = 2 * time.Hour
	foundMax           = 300
)

// A desktop browser's, so shops answer with the page a wearer would see.
const pageUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

type identifyConfig struct {
	APIKey  string
	BaseURL string
	// Timeout bounds the whole call; products ready by then are answered.
	Timeout time.Duration
	Vision  *http.Client
	// Pages reads shop pages; the default refuses private addresses.
	Pages *http.Client
}

type identifier struct {
	cfg   identifyConfig
	slots chan struct{}

	mu    sync.Mutex
	found map[string]*foundEntry // by item id
	ids   map[string]string      // page key -> item id
}

// foundEntry is a product found online, kept so quote, order and try-on can
// use its id.
type foundEntry struct {
	product Product
	kind    string
	at      time.Time
}

func newIdentifier(cfg identifyConfig) *identifier {
	if cfg.BaseURL == "" {
		cfg.BaseURL = "https://vision.googleapis.com"
	}
	cfg.BaseURL = strings.TrimRight(cfg.BaseURL, "/")
	if cfg.Timeout <= 0 {
		cfg.Timeout = 14 * time.Second
	}
	if cfg.Vision == nil {
		cfg.Vision = &http.Client{Timeout: 30 * time.Second}
	}
	if cfg.Pages == nil {
		cfg.Pages = publicWebClient()
	}
	return &identifier{cfg: cfg, slots: make(chan struct{}, identifyConcurrent), found: map[string]*foundEntry{}, ids: map[string]string{}}
}

// enabled is false for a nil identifier or one without a key.
func (id *identifier) enabled() bool { return id != nil && id.cfg.APIKey != "" }

// publicWebClient only connects to public addresses. The check runs on the
// dialed address, so redirects and DNS answers pointing inside are refused too.
func publicWebClient() *http.Client {
	dialer := &net.Dialer{
		Timeout: pageTimeout,
		Control: func(_, address string, _ syscall.RawConn) error {
			host, _, err := net.SplitHostPort(address)
			if err != nil {
				return err
			}
			ip, err := netip.ParseAddr(host)
			if err != nil {
				return err
			}
			ip = ip.Unmap()
			if !ip.IsGlobalUnicast() || ip.IsPrivate() || ip.IsLoopback() || ip.IsLinkLocalUnicast() || ip.IsUnspecified() {
				return fmt.Errorf("refusing to connect to %s", ip)
			}
			return nil
		},
	}
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.Proxy = nil // a proxy would dial on our behalf, past the check
	tr.DialContext = dialer.DialContext
	return &http.Client{
		Transport: tr,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) > pageMaxRedirects {
				return errors.New("too many redirects")
			}
			if req.URL.Scheme != "https" {
				return errors.New("redirect away from https")
			}
			return nil
		},
	}
}

// foundItem is one product in an /api/identify answer: the catalog's
// Product fields plus how it was found.
type foundItem struct {
	Product
	Match      string `json:"match"` // exact | similar
	Image      string `json:"image"`
	SizesKnown bool   `json:"sizes_known"`
	// PriceKnown is false for a shop whose page the server could not read:
	// its price (0 here) shows only at its own checkout.
	PriceKnown bool `json:"price_known"`
}

// identifyResult is one /api/identify answer; see json for the fields each
// status carries.
type identifyResult struct {
	Status    string // found | none | unavailable | failed
	Guess     string
	Kind      string
	Labels    []string
	Items     []foundItem
	Seconds   float64
	Code      string
	Message   string
	Retryable bool
}

func (r identifyResult) json() map[string]any {
	switch r.Status {
	case "found":
		return map[string]any{"status": r.Status, "guess": r.Guess, "kind": r.Kind, "labels": r.Labels, "items": r.Items, "seconds": r.Seconds}
	case "none":
		return map[string]any{"status": r.Status, "guess": r.Guess, "kind": r.Kind, "labels": r.Labels, "message": r.Message, "seconds": r.Seconds}
	case "failed":
		return map[string]any{"status": r.Status, "code": r.Code, "message": r.Message, "retryable": r.Retryable}
	default:
		return map[string]any{"status": r.Status, "message": r.Message}
	}
}

var identifyUnavailable = identifyResult{Status: "unavailable", Message: "Recognition needs a GOOGLE_VISION_API_KEY on the server."}

func identifyFailed(code, msg string, retryable bool) identifyResult {
	return identifyResult{Status: "failed", Code: code, Message: msg, Retryable: retryable}
}

func (s *server) handleIdentify(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Photo  string `json:"photo"`
		Cutout string `json:"cutout"`
		Focus  *focus `json:"focus"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, identifyMaxBody))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			badRequest(w, fmt.Sprintf("The photos are too large; send at most %d MB.", identifyMaxBody>>20))
			return
		}
		badRequest(w, "Body must be {photo, cutout? | focus?}.")
		return
	}
	if !validPhoto(req.Photo) {
		badRequest(w, "photo must be a data:image/jpeg;base64, or data:image/png;base64, URI.")
		return
	}
	if req.Cutout != "" && !validPhoto(req.Cutout) {
		badRequest(w, "cutout must be a data:image/jpeg;base64, or data:image/png;base64, URI.")
		return
	}
	if req.Focus != nil && (req.Cutout != "" || !req.Focus.valid()) {
		badRequest(w, "focus must be {x, y, w, h} as fractions of the photo, and can't come with a cutout.")
		return
	}
	if !s.identify.enabled() {
		writeJSON(w, http.StatusOK, identifyUnavailable.json())
		return
	}
	if req.Focus != nil {
		crop, err := cropPhoto(req.Photo, *req.Focus)
		if err != nil {
			badRequest(w, "The photo couldn't be cropped to its focus.")
			return
		}
		req.Cutout = crop
	}
	start := time.Now()
	out := s.identify.run(r.Context(), s.catalog.Dresses, req.Photo, req.Cutout)
	secs := math.Round(time.Since(start).Seconds()*10) / 10
	switch out.Status {
	case "found", "none":
		out.Seconds = secs
		log.Printf("identify: %s %d items, guess %q, kind %q, %.1fs", out.Status, len(out.Items), out.Guess, out.Kind, secs)
	default:
		log.Printf("identify: %s %.1fs", out.Code, secs)
	}
	writeJSON(w, http.StatusOK, out.json())
}

// product is a catalog dress or thing, or a product recognition found, by id.
func (s *server) product(id string) (Product, bool) {
	if p, ok := s.catalog.find(id); ok {
		return p, true
	}
	e, ok := s.identify.lookup(id)
	return e.product, ok
}

const imageMaxBody = 8 << 20

// handleImage serves a product's own photo from this origin, so the label
// can draw it: shops rarely let another page read their images. Only the
// photo of a product the server already knows is fetched, never a URL from
// the client.
func (s *server) handleImage(w http.ResponseWriter, r *http.Request) {
	p, ok := s.product(r.PathValue("id"))
	if !ok || s.identify == nil || !strings.HasPrefix(p.Photos.Front, "https://") {
		http.NotFound(w, r)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 2*pageTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, p.Photos.Front, nil)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	req.Header.Set("User-Agent", pageUserAgent)
	req.Header.Set("Accept", "image/*")
	resp, err := s.identify.cfg.Pages.Do(req)
	if err != nil {
		http.Error(w, "the shop's photo didn't load", http.StatusBadGateway)
		return
	}
	defer resp.Body.Close()
	ct := resp.Header.Get("Content-Type")
	if resp.StatusCode != http.StatusOK || !strings.HasPrefix(ct, "image/") {
		http.Error(w, "the shop didn't answer with a photo", http.StatusBadGateway)
		return
	}
	w.Header().Set("Content-Type", ct)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "private, max-age=3600")
	_, _ = io.Copy(w, io.LimitReader(resp.Body, imageMaxBody))
}

// lookup returns a found product that has not expired.
func (id *identifier) lookup(itemID string) (foundEntry, bool) {
	if id == nil {
		return foundEntry{}, false
	}
	id.mu.Lock()
	defer id.mu.Unlock()
	e, ok := id.found[itemID]
	if !ok || time.Since(e.at) > foundTTL {
		return foundEntry{}, false
	}
	return *e, true
}

// register gives every item not from the catalog an id, reusing the one its
// page got earlier, and keeps it for foundTTL.
func (id *identifier) register(items []foundItem, kind string) {
	now := time.Now()
	id.mu.Lock()
	defer id.mu.Unlock()
	for k, e := range id.found {
		if now.Sub(e.at) > foundTTL {
			id.forget(k)
		}
	}
	for i := range items {
		it := &items[i]
		if it.ID != "" { // a catalog dress
			continue
		}
		key := pageKey(it.URL)
		itemID, ok := id.ids[key]
		if !ok {
			itemID = "f-" + randomHex(6)
		}
		it.ID = itemID
		id.found[itemID] = &foundEntry{product: it.Product, kind: kind, at: now}
		id.ids[key] = itemID
	}
	for len(id.found) > foundMax {
		oldest := ""
		for k, e := range id.found {
			if oldest == "" || e.at.Before(id.found[oldest].at) {
				oldest = k
			}
		}
		id.forget(oldest)
	}
}

func (id *identifier) forget(itemID string) {
	if e, ok := id.found[itemID]; ok {
		delete(id.ids, pageKey(e.product.URL))
		delete(id.found, itemID)
	}
}

// Vision's answer, only the fields used.
type visionEntity struct {
	Description string  `json:"description"`
	Score       float64 `json:"score"`
}

type visionImage struct {
	URL string `json:"url"`
}

type visionPage struct {
	URL                   string        `json:"url"`
	PageTitle             string        `json:"pageTitle"`
	FullMatchingImages    []visionImage `json:"fullMatchingImages"`
	PartialMatchingImages []visionImage `json:"partialMatchingImages"`
}

type visionResponse struct {
	WebDetection struct {
		BestGuessLabels []struct {
			Label string `json:"label"`
		} `json:"bestGuessLabels"`
		WebEntities             []visionEntity `json:"webEntities"`
		PagesWithMatchingImages []visionPage   `json:"pagesWithMatchingImages"`
		VisuallySimilarImages   []visionImage  `json:"visuallySimilarImages"`
	} `json:"webDetection"`
	LabelAnnotations []struct {
		Description string `json:"description"`
	} `json:"labelAnnotations"`
	Error *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

// candidate is a page that may sell the garment.
type candidate struct {
	url    string
	key    string
	title  string   // the page's title, as Google has it
	image  string   // the image Vision matched on that page
	images []string // every matching image, to spot catalog photos
	tier   int      // tierFull, tierPartial or tierSimilar
	seq    int
}

const (
	tierCatalog = iota
	tierFull
	tierPartial
	tierSimilar
)

type hit struct {
	tier, seq int
	item      foundItem
}

// run recognises the garment in photo (and its cut-out, if any) and finds it
// for sale. Photos are never logged or kept.
func (id *identifier) run(ctx context.Context, catalog []Product, photo, cutout string) identifyResult {
	select {
	case id.slots <- struct{}{}:
		defer func() { <-id.slots }()
	default:
		return identifyFailed("busy", "Recognition is already looking at three photos. Try again in a few seconds.", true)
	}

	parent := ctx
	ctx, cancel := context.WithTimeout(ctx, id.cfg.Timeout)
	defer cancel()
	stopped := func(r identifyResult) identifyResult {
		if parent.Err() != nil {
			return identifyFailed("canceled", "The request was canceled.", true)
		}
		if ctx.Err() != nil {
			return identifyFailed("timeout", fmt.Sprintf("Recognition took longer than %.0f seconds. Try again.", id.cfg.Timeout.Seconds()), true)
		}
		return r
	}

	images := []string{photo}
	if cutout != "" {
		images = append(images, cutout)
	}
	responses, fail := id.annotate(ctx, contentRequest(images))
	if fail != nil {
		return stopped(*fail)
	}

	out := identifyResult{Guess: bestGuess(responses), Labels: labels(responses)}
	exact := pageCandidates(responses, nil, tierFull, nil)
	seen := map[string]bool{}
	for _, c := range exact {
		seen[c.key] = true
	}
	similar := similarImages(responses)

	var (
		mu   sync.Mutex
		hits []hit
		wg   sync.WaitGroup
		sem  = make(chan struct{}, identifyFetches)
	)
	match := catalogMatcher(catalog)
	read := func(cands []candidate) {
		for _, c := range cands {
			if p, ok := match(c); ok {
				mu.Lock()
				hits = append(hits, hit{tierCatalog, c.seq, foundItem{Product: p, Match: "exact", Image: p.Photos.Front, SizesKnown: true, PriceKnown: true}})
				mu.Unlock()
				continue
			}
			if !strings.HasPrefix(c.url, "https://") {
				continue
			}
			wg.Add(1)
			go func() {
				defer wg.Done()
				select {
				case sem <- struct{}{}:
					defer func() { <-sem }()
				case <-ctx.Done():
					return
				}
				if it, ok := id.readPage(ctx, c); ok {
					mu.Lock()
					hits = append(hits, hit{c.tier, c.seq, it})
					mu.Unlock()
				}
			}()
		}
	}
	if len(similar) > 0 {
		// Hop 2 asks about pages selling look-alikes while hop 1's pages
		// are read; failing, it only means no similar candidates.
		wg.Add(1)
		go func() {
			defer wg.Done()
			rs, fail := id.annotate(ctx, uriRequest(similar))
			if fail == nil {
				read(pageCandidates(rs, similar, tierSimilar, seen))
			}
		}()
	}
	read(exact)

	done := make(chan struct{})
	go func() {
		wg.Wait()
		close(done)
	}()
	select {
	case <-done:
	case <-ctx.Done():
		// Answer with what is ready.
	}
	mu.Lock()
	ready := slices.Clone(hits)
	mu.Unlock()

	out.Items = rank(ready)
	words := []string{out.Guess}
	words = append(words, out.Labels...)
	if len(out.Items) > 0 {
		words = append(words, out.Items[0].Name)
	}
	out.Kind = garmentKind(words)
	if len(out.Items) == 0 {
		if ctx.Err() != nil {
			return stopped(out)
		}
		out.Status = "none"
		out.Message = "Couldn't find this for sale online."
		return out
	}
	id.register(out.Items, out.Kind)
	out.Status = "found"
	return out
}

// contentRequest is the annotate body for the camera's images. The base64
// payloads are streamed as they are, never copied.
func contentRequest(images []string) io.Reader {
	const feats = `"},"features":[{"type":"WEB_DETECTION","maxResults":20},{"type":"LABEL_DETECTION","maxResults":15}]}`
	parts := []io.Reader{strings.NewReader(`{"requests":[`)}
	for i, img := range images {
		_, payload, _ := strings.Cut(img, ",")
		open := `{"image":{"content":"`
		if i > 0 {
			open = "," + open
		}
		parts = append(parts, strings.NewReader(open), strings.NewReader(payload), strings.NewReader(feats))
	}
	parts = append(parts, strings.NewReader(`]}`))
	return io.MultiReader(parts...)
}

// uriRequest asks Vision where else each image URL appears.
func uriRequest(uris []string) io.Reader {
	type source struct {
		ImageURI string `json:"imageUri"`
	}
	type image struct {
		Source source `json:"source"`
	}
	type feature struct {
		Type       string `json:"type"`
		MaxResults int    `json:"maxResults"`
	}
	type request struct {
		Image    image     `json:"image"`
		Features []feature `json:"features"`
	}
	reqs := make([]request, len(uris))
	for i, u := range uris {
		reqs[i] = request{Image: image{Source: source{ImageURI: u}}, Features: []feature{{"WEB_DETECTION", 10}}}
	}
	body, _ := json.Marshal(map[string]any{"requests": reqs})
	return bytes.NewReader(body)
}

// annotate sends one images:annotate call. The key goes in a header so it
// never shows up in a URL or a log.
func (id *identifier) annotate(ctx context.Context, body io.Reader) ([]visionResponse, *identifyResult) {
	fail := func(code, msg string, retryable bool) ([]visionResponse, *identifyResult) {
		r := identifyFailed(code, msg, retryable)
		return nil, &r
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, id.cfg.BaseURL+"/v1/images:annotate", body)
	if err != nil {
		return fail("vision_error", "Could not reach Google Vision.", false)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Goog-Api-Key", id.cfg.APIKey)
	resp, err := id.cfg.Vision.Do(req)
	if err != nil {
		return fail("vision_error", "Could not reach Google Vision.", true)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return fail("vision_error", "Google Vision's answer was cut off.", true)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		var apiErr struct {
			Error struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		_ = json.Unmarshal(raw, &apiErr)
		msg := clip(apiErr.Error.Message, 200)
		switch resp.StatusCode {
		case http.StatusUnauthorized, http.StatusForbidden:
			// 403 also means the API is not enabled or billing is off:
			// Google's own words say which.
			if msg == "" {
				return fail("vision_auth", "Google Vision refused the server's GOOGLE_VISION_API_KEY.", false)
			}
			return fail("vision_auth", "Google Vision refused the server's key: "+msg, false)
		case http.StatusTooManyRequests:
			return fail("vision_limit", "Google Vision is busy. Try again in a moment.", true)
		}
		if msg == "" {
			return fail("vision_error", fmt.Sprintf("Google Vision answered HTTP %d.", resp.StatusCode), true)
		}
		return fail("vision_error", fmt.Sprintf("Google Vision answered HTTP %d: %s", resp.StatusCode, msg), true)
	}
	var ans struct {
		Responses []visionResponse `json:"responses"`
	}
	if err := json.Unmarshal(raw, &ans); err != nil || len(ans.Responses) == 0 {
		return fail("vision_error", "Google Vision answered with something unreadable.", true)
	}
	msg := ""
	for _, r := range ans.Responses {
		if r.Error == nil {
			return ans.Responses, nil
		}
		msg = r.Error.Message
	}
	return fail("vision_error", "Google Vision could not read the photo: "+clip(msg, 200), true)
}

func bestGuess(rs []visionResponse) string {
	for _, r := range rs {
		for _, l := range r.WebDetection.BestGuessLabels {
			if s := strings.TrimSpace(l.Label); s != "" {
				return s
			}
		}
	}
	return ""
}

// labels are Vision's labels, then its web entities by score, without
// repeats: at most 8.
func labels(rs []visionResponse) []string {
	out := []string{}
	seen := map[string]bool{}
	add := func(s string) {
		s = strings.TrimSpace(s)
		if k := strings.ToLower(s); s != "" && !seen[k] && len(out) < 8 {
			seen[k] = true
			out = append(out, s)
		}
	}
	for _, r := range rs {
		for _, l := range r.LabelAnnotations {
			add(l.Description)
		}
	}
	for _, r := range rs {
		ents := slices.Clone(r.WebDetection.WebEntities)
		slices.SortStableFunc(ents, func(a, b visionEntity) int {
			switch {
			case a.Score > b.Score:
				return -1
			case a.Score < b.Score:
				return 1
			}
			return 0
		})
		for _, e := range ents {
			add(e.Description)
		}
	}
	return out
}

var kindWords = []struct {
	kind  string
	words []string
}{
	{"one-piece", []string{"dress", "gown", "jumpsuit", "romper"}},
	{"bottom", []string{"trousers", "pants", "jeans", "skirt", "shorts", "leggings"}},
	{"top", []string{"shirt", "t-shirt", "tee", "top", "blouse", "sweater", "jumper", "hoodie", "cardigan", "jacket", "coat", "blazer", "vest", "polo", "sweatshirt", "knit"}},
}

// garmentKind tells FASHN which part of the body the garment covers, from
// the words describing it.
func garmentKind(texts []string) string {
	words := map[string]bool{}
	for _, t := range texts {
		for _, w := range strings.FieldsFunc(strings.ToLower(t), func(r rune) bool {
			return !(r >= 'a' && r <= 'z' || r >= '0' && r <= '9')
		}) {
			words[w] = true
			// Plurals: dresses, skirts, tops.
			words[strings.TrimSuffix(w, "s")] = true
			words[strings.TrimSuffix(w, "es")] = true
		}
	}
	for _, k := range kindWords {
		for _, w := range k.words {
			if words[w] {
				return k.kind
			}
		}
	}
	return ""
}

// Hosts that are never shops; any of these labels in the host name.
var notShops = map[string]bool{"pinterest": true, "instagram": true, "facebook": true, "youtube": true, "reddit": true, "twitter": true, "tiktok": true, "tumblr": true, "wikipedia": true}

func notAShop(host string) bool {
	host = strings.ToLower(host)
	if host == "x.com" || strings.HasSuffix(host, ".x.com") {
		return true
	}
	for _, l := range strings.Split(host, ".") {
		if notShops[l] {
			return true
		}
	}
	return false
}

// pageCandidates lists the pages in rs, full matches before partial ones,
// one per page, at most identifyMaxPages, skipping skip. For hop 2, uris are
// the images asked about: a page's image falls back to its uri.
func pageCandidates(rs []visionResponse, uris []string, tier int, skip map[string]bool) []candidate {
	var full, partial []candidate
	for i, r := range rs {
		if r.Error != nil {
			continue
		}
		for _, p := range r.WebDetection.PagesWithMatchingImages {
			u, err := url.Parse(p.URL)
			if err != nil || u.Host == "" || notAShop(u.Hostname()) {
				continue
			}
			c := candidate{url: p.URL, key: pageKey(p.URL), title: p.PageTitle, tier: tier}
			for _, im := range p.FullMatchingImages {
				c.images = append(c.images, im.URL)
			}
			for _, im := range p.PartialMatchingImages {
				c.images = append(c.images, im.URL)
			}
			if len(c.images) > 0 {
				c.image = c.images[0]
			} else if i < len(uris) {
				c.image = uris[i]
			}
			if tier == tierSimilar || len(p.FullMatchingImages) > 0 {
				full = append(full, c)
			} else {
				c.tier = tierPartial
				partial = append(partial, c)
			}
		}
	}
	var out []candidate
	seen := map[string]bool{}
	for _, c := range append(full, partial...) {
		if seen[c.key] || skip[c.key] || len(out) == identifyMaxPages {
			continue
		}
		seen[c.key] = true
		c.seq = len(out)
		out = append(out, c)
	}
	return out
}

// similarImages picks the look-alike image URLs for hop 2: https only, one
// per host before a second from any host.
func similarImages(rs []visionResponse) []string {
	var first, rest []string
	hosts := map[string]bool{}
	seen := map[string]bool{}
	for _, r := range rs {
		for _, im := range r.WebDetection.VisuallySimilarImages {
			u, err := url.Parse(im.URL)
			if err != nil || u.Scheme != "https" || u.Host == "" || seen[im.URL] {
				continue
			}
			seen[im.URL] = true
			if h := strings.ToLower(u.Hostname()); !hosts[h] {
				hosts[h] = true
				first = append(first, im.URL)
			} else {
				rest = append(rest, im.URL)
			}
		}
	}
	out := append(first, rest...)
	return out[:min(len(out), identifySimilar)]
}

// A leading locale segment: /en/, /fr-be/, /en_GB/.
var localeSegment = regexp.MustCompile(`^/[a-zA-Z]{2}(?:[-_][a-zA-Z]{2})?(?:/|$)`)

// pageKey identifies a page whatever its scheme, www., locale, query or
// trailing slash.
func pageKey(raw string) string {
	u, err := url.Parse(raw)
	if err != nil {
		return raw
	}
	host := strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.")
	path := localeSegment.ReplaceAllString(u.Path, "/")
	return host + strings.TrimRight(path, "/")
}

func urlPath(raw string) string {
	u, err := url.Parse(raw)
	if err != nil {
		return ""
	}
	return u.Path
}

// catalogMatcher spots a catalog dress by its page or its own photos.
func catalogMatcher(catalog []Product) func(candidate) (Product, bool) {
	pages := map[string]int{}
	photos := map[string]int{}
	for i, p := range catalog {
		pages[pageKey(p.URL)] = i
		for _, ph := range []string{p.Photos.Front, p.Photos.Back} {
			if path := urlPath(ph); path != "" && path != "/" {
				photos[path] = i
			}
		}
	}
	return func(c candidate) (Product, bool) {
		if i, ok := pages[c.key]; ok {
			return catalog[i], true
		}
		for _, im := range c.images {
			if i, ok := photos[urlPath(im)]; ok {
				return catalog[i], true
			}
		}
		return Product{}, false
	}
}

// rank orders catalog dresses, exact pages (full matches first) and similar
// ones, products with a price before those without, one per page and per
// product name in a store.
func rank(hits []hit) []foundItem {
	slices.SortStableFunc(hits, func(a, b hit) int {
		if a.tier != b.tier {
			return a.tier - b.tier
		}
		if a.item.PriceKnown != b.item.PriceKnown {
			if a.item.PriceKnown {
				return -1
			}
			return 1
		}
		return a.seq - b.seq
	})
	items := []foundItem{}
	seen := map[string]bool{}
	for _, h := range hits {
		page := "page " + pageKey(h.item.URL)
		name := "name " + strings.ToLower(h.item.Name) + "\x00" + strings.ToLower(h.item.Store)
		if seen[page] || seen[name] {
			continue
		}
		seen[page], seen[name] = true, true
		items = append(items, h.item)
		if len(items) == identifyMaxItems {
			break
		}
	}
	return items
}

// botPageMax: a page smaller than this with no product on it is a shop's
// bot check, not its product page.
const botPageMax = 16 << 10

// readPage reads a shop page for a product with a name, a price and a
// currency. Many shops turn a server away (a bot check, a rate limit): such
// a page still counts when Google's listing looks like a product page, and
// its price then shows only at the shop's own checkout.
func (id *identifier) readPage(ctx context.Context, c candidate) (foundItem, bool) {
	page, status := id.get(ctx, c.url, "text/html,application/xhtml+xml")
	if page == nil {
		if status == http.StatusNotFound || status == http.StatusGone {
			return foundItem{}, false
		}
		return listingItem(c)
	}
	base, _ := url.Parse(c.url)
	p := parseProductPage(page)
	if m := shopifyPath.FindStringSubmatch(base.Path); m != nil {
		js := *base
		js.Path, js.RawPath, js.RawQuery, js.Fragment = m[1]+"/products/"+m[2]+".js", "", "", ""
		if raw, _ := id.get(ctx, js.String(), "application/json"); raw != nil {
			p.addShopify(raw)
		}
	}
	if it, ok := p.item(c, base); ok {
		return it, true
	}
	if len(page) < botPageMax {
		return listingItem(c)
	}
	return foundItem{}, false
}

var (
	// A product page's address, as shops write them, and addresses that are
	// never one.
	productPath = regexp.MustCompile(`(?i)/(products?|p|dp|prd|pd|items?|itm|buy)/|[-_/]p-?\d{4,}|\.html?$`)
	listingPath = regexp.MustCompile(`(?i)/(search|blogs?|news|articles?|stories|lookbooks?|magazine|journal|tags?|pin|ideas)(/|$)`)
	titleSeps   = regexp.MustCompile(`\s+[|–—·-]\s+`)
)

// assumedSizes stand in when a shop's sizes could not be read; the shop
// confirms the real ones at checkout.
func assumedSizes() []Size {
	return []Size{{"XS", true}, {"S", true}, {"M", true}, {"L", true}, {"XL", true}}
}

// listingItem is what Google's result says about a page the server could
// not read: its title and the image that matched. Only pages whose address
// looks like a product's count. The price is unknown (0) until the shop's
// own checkout shows it.
func listingItem(c candidate) (foundItem, bool) {
	u, err := url.Parse(c.url)
	if err != nil || !productPath.MatchString(u.Path) || listingPath.MatchString(u.Path) {
		return foundItem{}, false
	}
	// "Wrap Top – Ganni | Shop": the product first, the shop last.
	parts := titleSeps.Split(plainText(c.title), -1)
	name := clip(strings.TrimSpace(parts[0]), 80)
	if name == "" {
		return foundItem{}, false
	}
	store := strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.")
	maker := store
	if last := strings.TrimSpace(parts[len(parts)-1]); len(parts) > 1 && last != "" && utf8.RuneCountInString(last) <= 30 {
		maker = last
	}
	match := "exact"
	if c.tier == tierSimilar {
		match = "similar"
	}
	return foundItem{
		Product: Product{
			Name:    name,
			Maker:   maker,
			Store:   store,
			URL:     c.url,
			Checked: time.Now().Format("2006-01-02"),
			Photos:  Photos{Front: c.image},
			Sizes:   assumedSizes(),
		},
		Match: match,
		Image: c.image,
	}, true
}

// get reads up to pageMaxBody of a 2xx page. A page that could not be read
// comes back nil with its HTTP status, or 0 when the shop never answered.
func (id *identifier) get(ctx context.Context, rawURL, accept string) ([]byte, int) {
	ctx, cancel := context.WithTimeout(ctx, pageTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, 0
	}
	req.Header.Set("User-Agent", pageUserAgent)
	req.Header.Set("Accept-Language", "en")
	req.Header.Set("Accept", accept)
	resp, err := id.cfg.Pages.Do(req)
	if err != nil {
		return nil, 0
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, resp.StatusCode
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, pageMaxBody))
	if err != nil {
		return nil, 0
	}
	return raw, resp.StatusCode
}

// pageProduct is what a shop page says about its product.
type pageProduct struct {
	name, nameFromTitle string // nameFromTitle: og:title, which may end in the store
	description, colour string
	brand, store, image string
	price               float64
	currency            string
	sizes               []Size
	shopifyVendor       string
	shopifyPrice        float64
	shopifySizes        []Size
}

var (
	ldScripts   = regexp.MustCompile(`(?is)<script[^>]*type\s*=\s*["']?application/ld\+json["']?[^>]*>(.*?)</script>`)
	metaTags    = regexp.MustCompile(`(?is)<meta\s[^>]*>`)
	tagAttrs    = regexp.MustCompile(`(?is)([a-z:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')`)
	htmlTags    = regexp.MustCompile(`(?s)<[^>]*>`)
	shopifyPath = regexp.MustCompile(`(?i)^(/[a-z]{2}(?:[-_][a-z]{2})?)?/products/([^/.]+)/?$`)
	sizeOption  = regexp.MustCompile(`(?i)size|taille|maat|gr(ö|oe)(ß|ss)e|talla|taglia`)
	currencyRe  = regexp.MustCompile(`^[A-Z]{3}$`)
)

func parseProductPage(page []byte) pageProduct {
	var p pageProduct
	for _, m := range ldScripts.FindAllSubmatch(page, -1) {
		var v any
		raw := bytes.TrimSpace(m[1])
		if err := json.Unmarshal(raw, &v); err != nil {
			// Shops often leave raw line breaks inside JSON-LD strings.
			raw = bytes.Map(func(r rune) rune {
				if r == '\n' || r == '\r' || r == '\t' {
					return ' '
				}
				return r
			}, raw)
			if json.Unmarshal(raw, &v) != nil {
				continue
			}
		}
		if node := ldProduct(v); node != nil {
			p.readLD(node)
			break
		}
	}
	meta := map[string]string{}
	for _, tag := range metaTags.FindAll(page, -1) {
		var key, content string
		for _, a := range tagAttrs.FindAllSubmatch(tag, -1) {
			val := string(a[2]) + string(a[3])
			switch strings.ToLower(string(a[1])) {
			case "property", "name":
				key = strings.ToLower(val)
			case "content":
				content = html.UnescapeString(val)
			}
		}
		if _, ok := meta[key]; key != "" && !ok {
			meta[key] = strings.TrimSpace(content)
		}
	}
	first := func(keys ...string) string {
		for _, k := range keys {
			if v := meta[k]; v != "" {
				return v
			}
		}
		return ""
	}
	if p.name == "" {
		p.nameFromTitle = first("og:title")
	}
	if p.description == "" {
		p.description = first("og:description", "description")
	}
	if p.image == "" {
		p.image = first("og:image", "og:image:secure_url")
	}
	if p.brand == "" {
		p.brand = first("product:brand")
	}
	p.store = first("og:site_name")
	if p.price <= 0 {
		p.price = parsePrice(first("product:price:amount", "og:price:amount"))
	}
	if p.currency == "" {
		p.currency = first("product:price:currency", "og:price:currency")
	}
	return p
}

// ldProduct finds the Product or ProductGroup in a JSON-LD document: an
// object, an array of them or an @graph.
func ldProduct(v any) map[string]any {
	switch v := v.(type) {
	case []any:
		var found map[string]any
		for _, e := range v {
			if n := ldProduct(e); n != nil {
				if found == nil {
					found = n
				}
				if offerPrice(readOffers(n["offers"])) > 0 {
					return n
				}
			}
		}
		return found
	case map[string]any:
		if g, ok := v["@graph"]; ok {
			return ldProduct(g)
		}
		if ldIs(v, "Product") || ldIs(v, "ProductGroup") {
			return v
		}
		if m, ok := v["mainEntity"]; ok {
			return ldProduct(m)
		}
	}
	return nil
}

func ldIs(m map[string]any, typ string) bool {
	switch t := m["@type"].(type) {
	case string:
		return t == typ || strings.HasSuffix(t, "/"+typ)
	case []any:
		for _, e := range t {
			if s, ok := e.(string); ok && (s == typ || strings.HasSuffix(s, "/"+typ)) {
				return true
			}
		}
	}
	return false
}

// ldString reads text that may be a string, a number, {name} or a list.
func ldString(v any) string {
	switch v := v.(type) {
	case string:
		return strings.TrimSpace(v)
	case float64:
		return strconv.FormatFloat(v, 'f', -1, 64)
	case map[string]any:
		if s := ldString(v["name"]); s != "" {
			return s
		}
		return ldString(v["@value"])
	case []any:
		for _, e := range v {
			if s := ldString(e); s != "" {
				return s
			}
		}
	}
	return ""
}

// ldImage reads an image that may be a URL, {url} or a list of either.
func ldImage(v any) string {
	switch v := v.(type) {
	case string:
		return strings.TrimSpace(v)
	case map[string]any:
		if s := ldImage(v["url"]); s != "" {
			return s
		}
		return ldImage(v["contentUrl"])
	case []any:
		for _, e := range v {
			if s := ldImage(e); s != "" {
				return s
			}
		}
	}
	return ""
}

type offer struct {
	price        float64
	currency     string
	availability string
}

// readOffers flattens an Offer, a list of offers or an AggregateOffer.
func readOffers(v any) []offer {
	switch v := v.(type) {
	case []any:
		var out []offer
		for _, e := range v {
			out = append(out, readOffers(e)...)
		}
		return out
	case map[string]any:
		o := offer{price: ldPrice(v["price"]), currency: ldString(v["priceCurrency"]), availability: ldString(v["availability"])}
		if o.price <= 0 {
			o.price = ldPrice(v["lowPrice"])
		}
		spec := v["priceSpecification"]
		if l, ok := spec.([]any); ok && len(l) > 0 {
			spec = l[0]
		}
		if s, ok := spec.(map[string]any); ok {
			if o.price <= 0 {
				o.price = ldPrice(s["price"])
			}
			if o.currency == "" {
				o.currency = ldString(s["priceCurrency"])
			}
		}
		out := []offer{o}
		if nested, ok := v["offers"]; ok {
			for _, n := range readOffers(nested) {
				if n.currency == "" {
					n.currency = o.currency
				}
				out = append(out, n)
			}
		}
		return out
	}
	return nil
}

func offerPrice(offers []offer) float64 {
	for _, o := range offers {
		if o.price > 0 {
			return o.price
		}
	}
	return 0
}

// inStock reads a schema.org availability; none given means available.
func inStock(availability string) bool {
	for _, gone := range []string{"OutOfStock", "SoldOut", "Discontinued"} {
		if strings.HasSuffix(availability, gone) {
			return false
		}
	}
	return true
}

func anyInStock(offers []offer) bool {
	for _, o := range offers {
		if inStock(o.availability) {
			return true
		}
	}
	return len(offers) == 0
}

func ldPrice(v any) float64 {
	switch v := v.(type) {
	case float64:
		return v
	case string:
		return parsePrice(v)
	}
	return 0
}

// parsePrice reads "615.00", "1.234,56", "1,234.56" or "€ 615".
func parsePrice(s string) float64 {
	s = strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' || r == '.' || r == ',' {
			return r
		}
		return -1
	}, s)
	dot, comma := strings.LastIndex(s, "."), strings.LastIndex(s, ",")
	switch {
	case dot >= 0 && comma >= 0:
		// The later separator is the decimal one.
		if dot > comma {
			s = strings.ReplaceAll(s, ",", "")
		} else {
			s = strings.ReplaceAll(s, ".", "")
			s = strings.Replace(s, ",", ".", 1)
		}
	case dot >= 0 || comma >= 0:
		sep := "."
		if comma >= 0 {
			sep = ","
		}
		i := strings.LastIndex(s, sep)
		if strings.Count(s, sep) > 1 || len(s)-i-1 == 3 {
			s = strings.ReplaceAll(s, sep, "") // thousands: 1,234 or 1.234.567
		} else {
			s = strings.Replace(s, sep, ".", 1)
		}
	}
	f, err := strconv.ParseFloat(s, 64)
	if err != nil || f < 0 {
		return 0
	}
	return f
}

func (p *pageProduct) readLD(n map[string]any) {
	p.name = ldString(n["name"])
	p.description = ldString(n["description"])
	p.brand = ldString(n["brand"])
	p.image = ldImage(n["image"])
	p.colour = ldString(n["color"])
	offers := readOffers(n["offers"])
	variants, _ := n["hasVariant"].([]any)
	for _, v := range variants {
		vm, ok := v.(map[string]any)
		if !ok {
			continue
		}
		vo := readOffers(vm["offers"])
		// A variant's size is one label, or the list of sizes it comes in.
		for _, label := range ldStrings(vm["size"]) {
			p.sizes = append(p.sizes, Size{Label: label, Available: anyInStock(vo)})
		}
		if p.image == "" {
			p.image = ldImage(vm["image"])
		}
		offers = append(offers, vo...)
	}
	for _, o := range offers {
		if o.price > 0 {
			p.price, p.currency = o.price, o.currency
			break
		}
	}
	if p.currency == "" {
		for _, o := range offers {
			if o.currency != "" {
				p.currency = o.currency
				break
			}
		}
	}
}

// addShopify reads a Shopify product's .js: its sizes in order, its vendor
// and its price in cents.
func (p *pageProduct) addShopify(raw []byte) {
	var js struct {
		Vendor   string            `json:"vendor"`
		Price    float64           `json:"price"`
		Options  []json.RawMessage `json:"options"`
		Variants []struct {
			Available bool     `json:"available"`
			Options   []string `json:"options"`
			Option1   string   `json:"option1"`
			Option2   string   `json:"option2"`
			Option3   string   `json:"option3"`
		} `json:"variants"`
	}
	if json.Unmarshal(raw, &js) != nil || len(js.Variants) == 0 {
		return
	}
	p.shopifyVendor = strings.TrimSpace(js.Vendor)
	p.shopifyPrice = js.Price / 100
	for i, o := range js.Options {
		var name string
		var opt struct {
			Name   string   `json:"name"`
			Values []string `json:"values"`
		}
		if json.Unmarshal(o, &name) != nil {
			if json.Unmarshal(o, &opt) != nil {
				continue
			}
			name = opt.Name
		}
		if !sizeOption.MatchString(name) {
			continue
		}
		value := func(k int) string {
			v := js.Variants[k]
			switch {
			case i < len(v.Options):
				return v.Options[i]
			case i == 0:
				return v.Option1
			case i == 1:
				return v.Option2
			case i == 2:
				return v.Option3
			}
			return ""
		}
		labels := opt.Values
		if len(labels) == 0 {
			for k := range js.Variants {
				if l := value(k); l != "" && !slices.Contains(labels, l) {
					labels = append(labels, l)
				}
			}
		}
		for _, l := range labels {
			s := Size{Label: l}
			for k, v := range js.Variants {
				if value(k) == l && v.Available {
					s.Available = true
				}
			}
			p.shopifySizes = append(p.shopifySizes, s)
		}
		return
	}
}

// item turns what the page said into a buyable product, or false when it
// lacks a name, a price or a currency.
func (p pageProduct) item(c candidate, base *url.URL) (foundItem, bool) {
	name := p.name
	if name == "" {
		name = p.nameFromTitle
		// "Wrap Top | Store" or "Wrap Top – Store": keep the product.
		for _, sep := range []string{" | ", " – "} {
			if i := strings.LastIndex(name, sep); i > 0 {
				name = name[:i]
				break
			}
		}
	}
	name = clip(plainText(name), 80)
	price, currency := p.price, strings.ToUpper(strings.TrimSpace(p.currency))
	if price <= 0 {
		price = p.shopifyPrice
	}
	if name == "" || price <= 0 || !currencyRe.MatchString(currency) {
		return foundItem{}, false
	}
	store := plainText(p.store)
	if store == "" {
		store = strings.TrimPrefix(strings.ToLower(base.Hostname()), "www.")
	}
	maker := plainText(p.brand)
	if maker == "" {
		maker = p.shopifyVendor
	}
	if maker == "" {
		maker = store
	}
	image := c.image
	if p.image != "" {
		if u, err := base.Parse(p.image); err == nil {
			image = u.String()
		}
	}
	sizes := p.shopifySizes
	if len(sizes) == 0 {
		sizes = p.sizes
	}
	sizes = cleanSizes(sizes)
	known := len(sizes) > 0
	if !known {
		sizes = assumedSizes()
	}
	match := "exact"
	if c.tier == tierSimilar {
		match = "similar"
	}
	return foundItem{
		Product: Product{
			Name:        name,
			Maker:       maker,
			Colour:      clip(plainText(p.colour), 40),
			Store:       store,
			URL:         c.url,
			Description: clip(plainText(p.description), 140),
			Price:       math.Round(price*100) / 100,
			Currency:    currency,
			Checked:     time.Now().Format("2006-01-02"),
			Photos:      Photos{Front: image},
			Sizes:       sizes,
		},
		Match:      match,
		Image:      image,
		SizesKnown: known,
		PriceKnown: true,
	}, true
}

// ldStrings reads a JSON-LD value that is one string or a list of them.
func ldStrings(v any) []string {
	list, ok := v.([]any)
	if !ok {
		if s := ldString(v); s != "" {
			return []string{s}
		}
		return nil
	}
	var out []string
	for _, e := range list {
		if s := ldString(e); s != "" {
			out = append(out, s)
		}
	}
	return out
}

// maxSizes is how many sizes fit on the label.
const maxSizes = 18

// cleanSizes trims labels and drops empty, overlong and repeated ones.
func cleanSizes(sizes []Size) []Size {
	var out []Size
	for _, s := range sizes {
		s.Label = strings.TrimSpace(s.Label)
		if s.Label == "" || utf8.RuneCountInString(s.Label) > 12 {
			continue
		}
		if i := slices.IndexFunc(out, func(o Size) bool { return o.Label == s.Label }); i >= 0 {
			out[i].Available = out[i].Available || s.Available
			continue
		}
		if len(out) < maxSizes {
			out = append(out, s)
		}
	}
	return out
}

// plainText strips tags and entities and collapses whitespace.
func plainText(s string) string {
	if strings.ContainsRune(s, '<') {
		s = htmlTags.ReplaceAllString(s, " ")
	}
	return strings.Join(strings.Fields(html.UnescapeString(s)), " ")
}

// clip shortens s to n characters at a word break, ending in "…".
func clip(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	r := []rune(s)[:n-1]
	cut := string(r)
	if i := strings.LastIndexByte(cut, ' '); i > len(cut)/2 {
		cut = cut[:i]
	}
	return strings.TrimRight(cut, " ,.;:-–") + "…"
}
