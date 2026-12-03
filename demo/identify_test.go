package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// fakeVision answers the camera's images with photo and hop 2's image URLs
// with similar, recording every call.
type fakeVision struct {
	*httptest.Server
	status  int
	photo   string
	similar string

	mu     sync.Mutex
	calls  int
	keys   []string
	bodies []string
	query  string
}

func newFakeVision(t *testing.T, photo, similar string) *fakeVision {
	t.Helper()
	f := &fakeVision{status: http.StatusOK, photo: photo, similar: similar}
	f.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		f.mu.Lock()
		defer f.mu.Unlock()
		if r.Method != http.MethodPost || r.URL.Path != "/v1/images:annotate" {
			t.Errorf("unexpected %s %s", r.Method, r.URL.Path)
		}
		f.calls++
		f.keys = append(f.keys, r.Header.Get("X-Goog-Api-Key"))
		f.bodies = append(f.bodies, string(body))
		f.query = r.URL.RawQuery
		w.Header().Set("Content-Type", "application/json")
		if strings.Contains(string(body), `"imageUri"`) {
			_, _ = w.Write([]byte(f.similar))
			return
		}
		w.WriteHeader(f.status)
		_, _ = w.Write([]byte(f.photo))
	}))
	t.Cleanup(f.Close)
	return f
}

// newShop serves pages by path over TLS and counts requests.
func newShop(t *testing.T, pages map[string]string) (*httptest.Server, *atomic.Int32) {
	t.Helper()
	var hits atomic.Int32
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		page, ok := pages[r.URL.Path]
		if !ok {
			http.NotFound(w, r)
			return
		}
		_, _ = w.Write([]byte(page))
	}))
	t.Cleanup(srv.Close)
	return srv, &hits
}

func identifyServer(t *testing.T, key, visionURL string, pages *http.Client) *server {
	t.Helper()
	s := newServer(testCatalog(t), newFixtureCheckout(0), nil, t.TempDir()+"/log")
	s.identify = newIdentifier(identifyConfig{APIKey: key, BaseURL: visionURL, Pages: pages, Timeout: 5 * time.Second})
	return s
}

// identifyAnswer is the /api/identify JSON, decoded.
type identifyAnswer struct {
	Status    string      `json:"status"`
	Code      string      `json:"code"`
	Message   string      `json:"message"`
	Retryable bool        `json:"retryable"`
	Guess     string      `json:"guess"`
	Kind      string      `json:"kind"`
	Labels    []string    `json:"labels"`
	Items     []foundItem `json:"items"`
}

func postIdentify(t *testing.T, h http.Handler) identifyAnswer {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/identify", strings.NewReader(`{"photo":"`+testPhoto+`"}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("HTTP %d: %s", rec.Code, rec.Body.String())
	}
	var out identifyAnswer
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("%v: %s", err, rec.Body.String())
	}
	return out
}

func ldPage(ld string) string {
	return `<html><head><title>x</title><script type="application/ld+json">` + ld + `</script></head><body>Hello</body></html>`
}

// visionPages is a photo answer listing pages, each with a full matching
// image.
func visionPages(guess string, labels []string, urls ...string) string {
	var pages, ann []string
	for _, u := range urls {
		pages = append(pages, fmt.Sprintf(`{"url":%q,"pageTitle":"t","fullMatchingImages":[{"url":"https://img.example/match.jpg"}]}`, u))
	}
	for _, l := range labels {
		ann = append(ann, fmt.Sprintf(`{"description":%q}`, l))
	}
	return fmt.Sprintf(`{"responses":[{"webDetection":{"bestGuessLabels":[{"label":%q}],"pagesWithMatchingImages":[%s]},"labelAnnotations":[%s]}]}`,
		guess, strings.Join(pages, ","), strings.Join(ann, ","))
}

const wrapTopLD = `{"@context":"https://schema.org","@graph":[{"@type":"WebPage","name":"Shop"},{"@type":["Product"],"name":"Wrap Top","description":"<p>A red <b>wrap</b> top &amp; more.</p>","brand":{"@type":"Brand","name":"Ganni"},"image":["/img/wrap.jpg"],"color":"Red","offers":{"@type":"Offer","price":"129.00","priceCurrency":"EUR","availability":"https://schema.org/InStock"}}]}`

func TestIdentifyReadsAnExactMatchPage(t *testing.T) {
	shop, _ := newShop(t, map[string]string{"/shop/wrap-top": ldPage(wrapTopLD)})
	v := newFakeVision(t, visionPages("red wrap top", []string{"Sleeve", "Top"}, shop.URL+"/shop/wrap-top"), `{"responses":[{}]}`)
	out := postIdentify(t, identifyServer(t, "gv-test", v.URL, shop.Client()).routes())

	if out.Status != "found" || out.Guess != "red wrap top" || out.Kind != "top" || len(out.Items) != 1 {
		t.Fatalf("got %+v", out)
	}
	it := out.Items[0]
	if !strings.HasPrefix(it.ID, "f-") || len(it.ID) != 14 {
		t.Errorf("id = %q", it.ID)
	}
	if it.Name != "Wrap Top" || it.Maker != "Ganni" || it.Price != 129 || it.Currency != "EUR" || it.Match != "exact" {
		t.Errorf("item = %+v", it)
	}
	if it.Image != shop.URL+"/img/wrap.jpg" || it.Photos.Front != it.Image {
		t.Errorf("image = %q, front = %q", it.Image, it.Photos.Front)
	}
	if it.Description != "A red wrap top & more." {
		t.Errorf("description = %q", it.Description)
	}
	if it.SizesKnown || len(it.Sizes) != 5 {
		t.Errorf("sizes = %v known=%v", it.Sizes, it.SizesKnown)
	}
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.keys[0] != "gv-test" || strings.Contains(v.query, "gv-test") {
		t.Errorf("key header %q, query %q", v.keys[0], v.query)
	}
	if !strings.Contains(v.bodies[0], `"content":"/9j/4AAQSkZJRg=="`) {
		t.Errorf("annotate body: %s", v.bodies[0])
	}
}

func TestIdentifyReadsShopifySizes(t *testing.T) {
	page := `<html><head>
<meta property="og:title" content="Silk Skirt | Maison">
<meta property="og:site_name" content="Maison">
<meta property="og:image" content="https://img.example/skirt.jpg">
<meta property="product:price:amount" content="1.234,56">
<meta property="product:price:currency" content="EUR">
</head></html>`
	js := `{"title":"Silk Skirt","vendor":"Atelier","price":123456,"options":[{"name":"Colour","values":["Black"]},{"name":"Size","values":["S","M","L"]}],
"variants":[{"available":true,"options":["Black","S"]},{"available":false,"options":["Black","M"]},{"available":true,"options":["Black","L"]}]}`
	shop, _ := newShop(t, map[string]string{"/en/products/silk-skirt": page, "/en/products/silk-skirt.js": js})
	v := newFakeVision(t, visionPages("black skirt", nil, shop.URL+"/en/products/silk-skirt"), `{"responses":[{}]}`)
	out := postIdentify(t, identifyServer(t, "gv-test", v.URL, shop.Client()).routes())

	if out.Status != "found" || len(out.Items) != 1 {
		t.Fatalf("got %+v", out)
	}
	it := out.Items[0]
	if it.Name != "Silk Skirt" || it.Store != "Maison" || it.Maker != "Atelier" || it.Price != 1234.56 || out.Kind != "bottom" {
		t.Errorf("item = %+v, kind %q", it, out.Kind)
	}
	want := []Size{{"S", true}, {"M", false}, {"L", true}}
	if !it.SizesKnown || fmt.Sprint(it.Sizes) != fmt.Sprint(want) {
		t.Errorf("sizes = %v known=%v", it.Sizes, it.SizesKnown)
	}
}

func TestIdentifyReadsAProductGroupsSizeLists(t *testing.T) {
	// A shop that lists each colour as a variant carrying every size it
	// comes in (asket.com does): the sizes are the union, in order.
	ld := `{"@type":"ProductGroup","name":"The T-Shirt","brand":"Asket","offers":{"@type":"Offer","price":95,"priceCurrency":"USD"},"hasVariant":[
{"@type":"Product","color":"White","size":["S-Short","S-Regular","M-Short"]},
{"@type":"Product","color":"Black","size":["S-Short","M-Short","M-Regular"]}]}`
	shop, _ := newShop(t, map[string]string{"/t-shirt-white": ldPage(ld)})
	v := newFakeVision(t, visionPages("white t-shirt", nil, shop.URL+"/t-shirt-white"), `{"responses":[{}]}`)
	out := postIdentify(t, identifyServer(t, "gv-test", v.URL, shop.Client()).routes())

	if out.Status != "found" || len(out.Items) != 1 {
		t.Fatalf("got %+v", out)
	}
	want := []Size{{"S-Short", true}, {"S-Regular", true}, {"M-Short", true}, {"M-Regular", true}}
	if it := out.Items[0]; !it.SizesKnown || fmt.Sprint(it.Sizes) != fmt.Sprint(want) {
		t.Errorf("sizes = %v known=%v", it.Sizes, it.SizesKnown)
	}
}

func TestIdentifyFindsVisuallySimilarProducts(t *testing.T) {
	shop, _ := newShop(t, map[string]string{"/p/look-alike": ldPage(`{"@type":"Product","name":"Look-alike Coat","offers":[{"@type":"Offer","price":89.5,"priceCurrency":"usd"}]}`)})
	photo := `{"responses":[{"webDetection":{"visuallySimilarImages":[{"url":"https://cdn.example/a.jpg"},{"url":"http://cdn.example/b.jpg"}]}}]}`
	similar := fmt.Sprintf(`{"responses":[{"webDetection":{"pagesWithMatchingImages":[{"url":%q}]}}]}`, shop.URL+"/p/look-alike")
	v := newFakeVision(t, photo, similar)
	out := postIdentify(t, identifyServer(t, "gv-test", v.URL, shop.Client()).routes())

	if out.Status != "found" || len(out.Items) != 1 {
		t.Fatalf("got %+v", out)
	}
	it := out.Items[0]
	if it.Match != "similar" || it.Name != "Look-alike Coat" || it.Currency != "USD" || it.Image != "https://cdn.example/a.jpg" {
		t.Errorf("item = %+v", it)
	}
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.calls != 2 || !strings.Contains(v.bodies[1], `"imageUri":"https://cdn.example/a.jpg"`) || strings.Contains(v.bodies[1], "b.jpg") {
		t.Errorf("calls %d, hop 2 body: %v", v.calls, v.bodies)
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestIdentifyRecognisesACatalogDressWithoutFetching(t *testing.T) {
	var fetched atomic.Int32
	pages := &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		fetched.Add(1)
		return nil, errors.New("no network in tests")
	})}
	v := newFakeVision(t, visionPages("red gown", []string{"Gown"}, "http://www.dvfbelgium.com/products/sofia-dress-1/?variant=7"), `{"responses":[{}]}`)
	out := postIdentify(t, identifyServer(t, "gv-test", v.URL, pages).routes())

	if out.Status != "found" || len(out.Items) != 1 {
		t.Fatalf("got %+v", out)
	}
	it := out.Items[0]
	if it.ID != "sofia" || it.Match != "exact" || !it.SizesKnown || it.Image != testDress(t).Photos.Front || out.Kind != "one-piece" {
		t.Errorf("item = %+v", it)
	}
	if n := fetched.Load(); n != 0 {
		t.Errorf("fetched %d pages", n)
	}
}

func TestIdentifyDropsPagesWithoutPrice(t *testing.T) {
	shop, _ := newShop(t, map[string]string{"/blog/jacket": ldPage(`{"@type":"Product","name":"Denim Jacket"}`)})
	v := newFakeVision(t, visionPages("blue denim jacket", []string{"Jacket", "Denim", "jacket"}, shop.URL+"/blog/jacket"), `{"responses":[{}]}`)
	out := postIdentify(t, identifyServer(t, "gv-test", v.URL, shop.Client()).routes())

	if out.Status != "none" || out.Guess != "blue denim jacket" || out.Kind != "top" || len(out.Items) != 0 {
		t.Fatalf("got %+v", out)
	}
	if fmt.Sprint(out.Labels) != "[Jacket Denim]" || out.Message != "Couldn't find this for sale online." {
		t.Errorf("labels %v, message %q", out.Labels, out.Message)
	}
}

func TestIdentifyKeepsAShopThatBlocksTheServer(t *testing.T) {
	// The product page answers 429 (a bot check); the blog post is readable
	// but sells nothing.
	shop := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/blog/how-to-wear-it" {
			_, _ = w.Write([]byte(ldPage(`{"@type":"Article","name":"How to wear it"}`)))
			return
		}
		http.Error(w, "local_rate_limited", http.StatusTooManyRequests)
	}))
	t.Cleanup(shop.Close)
	photo := fmt.Sprintf(`{"responses":[{"webDetection":{"bestGuessLabels":[{"label":"red wrap top"}],"pagesWithMatchingImages":[`+
		`{"url":%q,"pageTitle":"\u003cb\u003eWrap Top\u003c/b\u003e – Ganni | Boutique","fullMatchingImages":[{"url":"https://cdn.example/wrap.jpg"}]},`+
		`{"url":%q,"pageTitle":"How to wear it","fullMatchingImages":[{"url":"https://cdn.example/blog.jpg"}]}]}}]}`,
		shop.URL+"/products/wrap-top", shop.URL+"/blog/how-to-wear-it")
	v := newFakeVision(t, photo, `{"responses":[{}]}`)
	h := identifyServer(t, "gv-test", v.URL, shop.Client()).routes()
	out := postIdentify(t, h)

	if out.Status != "found" || len(out.Items) != 1 {
		t.Fatalf("got %+v", out)
	}
	it := out.Items[0]
	if it.Name != "Wrap Top" || it.Maker != "Boutique" || it.URL != shop.URL+"/products/wrap-top" || it.Image != "https://cdn.example/wrap.jpg" {
		t.Errorf("item = %+v", it)
	}
	if it.PriceKnown || it.Price != 0 || it.SizesKnown || len(it.Sizes) != 5 {
		t.Errorf("price known=%v %v, sizes known=%v %v", it.PriceKnown, it.Price, it.SizesKnown, it.Sizes)
	}
	// The offline checkout has no price to quote; it says so instead of
	// quoting zero.
	if q := post(t, h, "/api/quote", fmt.Sprintf(`{"dress":%q,"size":"M","idempotency_key":"k1"}`, it.ID)); q.Status != StatusFailed || q.Code != "no_price" {
		t.Errorf("quote: %+v", q)
	}
}

func TestIdentifyWithoutKeyIsUnavailable(t *testing.T) {
	v := newFakeVision(t, `{}`, `{}`)
	h := identifyServer(t, "", v.URL, nil).routes()
	out := postIdentify(t, h)
	if out.Status != "unavailable" || out.Message != "Recognition needs a GOOGLE_VISION_API_KEY on the server." {
		t.Fatalf("got %+v", out)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/catalog", nil))
	if !strings.Contains(rec.Body.String(), `"identify":{"enabled":false}`) {
		t.Errorf("catalog: %s", rec.Body.String())
	}
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.calls != 0 {
		t.Errorf("Vision saw %d calls without a key", v.calls)
	}
}

func TestIdentifyRefusedKeyCarriesGooglesMessage(t *testing.T) {
	v := newFakeVision(t, `{"error":{"code":403,"message":"Cloud Vision API has not been used in project 42 before or it is disabled.","status":"PERMISSION_DENIED"}}`, `{}`)
	v.status = http.StatusForbidden
	out := postIdentify(t, identifyServer(t, "gv-test", v.URL, nil).routes())
	if out.Status != "failed" || out.Code != "vision_auth" || out.Retryable {
		t.Fatalf("got %+v", out)
	}
	if !strings.Contains(out.Message, "Cloud Vision API has not been used in project 42") {
		t.Errorf("message = %q", out.Message)
	}
}

func TestFoundProductCanBeQuoted(t *testing.T) {
	shop, _ := newShop(t, map[string]string{"/shop/wrap-top": ldPage(wrapTopLD)})
	v := newFakeVision(t, visionPages("red wrap top", nil, shop.URL+"/shop/wrap-top"), `{"responses":[{}]}`)
	h := identifyServer(t, "gv-test", v.URL, shop.Client()).routes()
	found := postIdentify(t, h)
	if found.Status != "found" {
		t.Fatalf("identify: %+v", found)
	}
	out := post(t, h, "/api/quote", fmt.Sprintf(`{"dress":%q,"size":"M","idempotency_key":"k1"}`, found.Items[0].ID))
	if out.Status != StatusQuoted || out.Quote.Total != 129 || out.Quote.Currency != "EUR" || out.Quote.Dress != found.Items[0].ID {
		t.Fatalf("quote: %+v %+v", out, out.Quote)
	}
	if out := post(t, h, "/api/quote", `{"dress":"f-000000000000","size":"M","idempotency_key":"k2"}`); out.Code != "bad_request" {
		t.Errorf("unknown id: %+v", out)
	}
	// The same page found again keeps its id.
	if again := postIdentify(t, h); again.Items[0].ID != found.Items[0].ID {
		t.Errorf("id changed: %s then %s", found.Items[0].ID, again.Items[0].ID)
	}
}

func TestProductImageIsServedFromOurOrigin(t *testing.T) {
	shop, _ := newShop(t, map[string]string{"/shop/wrap-top": ldPage(wrapTopLD), "/img/wrap.jpg": "\xff\xd8\xff\xe0 jpeg bytes"})
	v := newFakeVision(t, visionPages("red wrap top", nil, shop.URL+"/shop/wrap-top"), `{"responses":[{}]}`)
	h := identifyServer(t, "gv-test", v.URL, shop.Client()).routes()
	found := postIdentify(t, h)
	if found.Status != "found" {
		t.Fatalf("identify: %+v", found)
	}
	get := func(id string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/image/"+id, nil))
		return rec
	}
	rec := get(found.Items[0].ID)
	if rec.Code != http.StatusOK || rec.Header().Get("Content-Type") != "image/jpeg" || rec.Body.String() != "\xff\xd8\xff\xe0 jpeg bytes" {
		t.Errorf("image: HTTP %d, %q, %q", rec.Code, rec.Header().Get("Content-Type"), rec.Body.String())
	}
	// An id the server never found has no photo to fetch.
	if rec := get("f-000000000000"); rec.Code != http.StatusNotFound {
		t.Errorf("unknown id: HTTP %d", rec.Code)
	}
}
