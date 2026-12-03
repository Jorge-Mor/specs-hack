package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

const (
	testPhoto  = "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
	testResult = "data:image/jpeg;base64,/9j/result"
)

// fakeFASHN answers /v1/run with run, and /v1/status with each of statuses in
// turn (repeating the last). It records every request and the run body.
type fakeFASHN struct {
	*httptest.Server
	run      func(w http.ResponseWriter)
	statuses []string

	mu       sync.Mutex
	requests int
	runBody  map[string]any
	auth     string
	polls    int
}

func newFakeFASHN(t *testing.T, statuses ...string) *fakeFASHN {
	t.Helper()
	f := &fakeFASHN{statuses: statuses}
	f.run = func(w http.ResponseWriter) { _, _ = w.Write([]byte(`{"id":"pred_1","error":null}`)) }
	f.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		defer f.mu.Unlock()
		f.requests++
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v1/run":
			f.auth = r.Header.Get("Authorization")
			if err := json.NewDecoder(r.Body).Decode(&f.runBody); err != nil {
				t.Errorf("run body: %v", err)
			}
			f.run(w)
		case r.Method == http.MethodGet && r.URL.Path == "/v1/status/pred_1":
			i := min(f.polls, len(f.statuses)-1)
			f.polls++
			_, _ = w.Write([]byte(f.statuses[i]))
		default:
			t.Errorf("unexpected %s %s", r.Method, r.URL.Path)
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	t.Cleanup(f.Close)
	return f
}

func tryOnServer(t *testing.T, key, baseURL string) http.Handler {
	t.Helper()
	s := newServer(testCatalog(t), &countingCheckout{}, nil, t.TempDir()+"/log")
	s.tryon = newTryOn(tryOnConfig{APIKey: key, BaseURL: baseURL, Poll: time.Millisecond, Timeout: 5 * time.Second})
	return s.routes()
}

func postTryOn(t *testing.T, h http.Handler, body string) (int, map[string]any) {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/tryon", strings.NewReader(body)))
	var out map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("%v: %s", err, rec.Body.String())
	}
	return rec.Code, out
}

func tryOnBody(dress string) string {
	b, _ := json.Marshal(map[string]string{"dress": dress, "photo": testPhoto})
	return string(b)
}

func TestTryOnDressesTheWearer(t *testing.T) {
	f := newFakeFASHN(t,
		`{"id":"pred_1","status":"processing","output":null,"error":null}`,
		`{"id":"pred_1","status":"completed","output":["`+testResult+`"],"error":null}`,
	)
	h := tryOnServer(t, "fa-test", f.URL)
	code, out := postTryOn(t, h, tryOnBody("sofia"))
	if code != http.StatusOK || out["status"] != "done" || out["dress"] != "sofia" || out["image"] != testResult {
		t.Fatalf("got %d %v", code, out)
	}
	if _, ok := out["seconds"].(float64); !ok {
		t.Errorf("seconds missing: %v", out)
	}

	f.mu.Lock()
	defer f.mu.Unlock()
	if f.auth != "Bearer fa-test" {
		t.Errorf("Authorization = %q", f.auth)
	}
	if f.polls != 2 {
		t.Errorf("polled %d times, want 2", f.polls)
	}
	if f.runBody["model_name"] != "tryon-v1.6" {
		t.Errorf("model_name = %v", f.runBody["model_name"])
	}
	in, _ := f.runBody["inputs"].(map[string]any)
	want := map[string]any{
		"category":           "one-pieces",
		"garment_photo_type": "model",
		"return_base64":      true,
		"garment_image":      testDress(t).Photos.Front,
		"model_image":        testPhoto,
	}
	for k, v := range want {
		if in[k] != v {
			t.Errorf("inputs.%s = %v, want %v", k, in[k], v)
		}
	}
}

func TestTryOnWithoutPoseAsksToStepBack(t *testing.T) {
	f := newFakeFASHN(t, `{"id":"pred_1","status":"failed","output":null,"error":{"name":"PoseError","message":"no pose"}}`)
	_, out := postTryOn(t, tryOnServer(t, "fa-test", f.URL), tryOnBody("sofia"))
	if out["status"] != "failed" || out["code"] != "no_pose" || out["retryable"] != false {
		t.Fatalf("got %v", out)
	}
	if msg, _ := out["message"].(string); !strings.Contains(msg, "head to knees") {
		t.Errorf("message = %q", msg)
	}
}

func TestTryOnWithoutKeyIsUnavailable(t *testing.T) {
	f := newFakeFASHN(t, `{}`)
	h := tryOnServer(t, "", f.URL)
	_, out := postTryOn(t, h, tryOnBody("sofia"))
	if out["status"] != "unavailable" || out["message"] != "The mirror needs a FASHN_API_KEY on the server." {
		t.Fatalf("got %v", out)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/catalog", nil))
	if !strings.Contains(rec.Body.String(), `"tryon":{"enabled":false}`) {
		t.Errorf("catalog: %s", rec.Body.String())
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.requests != 0 {
		t.Errorf("FASHN saw %d requests without a key", f.requests)
	}
}

func TestTryOnRefusesBadRequests(t *testing.T) {
	f := newFakeFASHN(t, `{}`)
	h := tryOnServer(t, "fa-test", f.URL)
	for name, body := range map[string]string{
		"unknown dress": tryOnBody("nope"),
		"no photo":      `{"dress":"sofia"}`,
		"not a photo":   `{"dress":"sofia","photo":"https://example.com/me.jpg"}`,
		"bad base64":    `{"dress":"sofia","photo":"data:image/png;base64,***"}`,
		"too large":     `{"dress":"sofia","photo":"data:image/jpeg;base64,` + strings.Repeat("A", tryOnMaxBody) + `"}`,
	} {
		code, out := postTryOn(t, h, body)
		if code != http.StatusBadRequest || out["code"] != "bad_request" {
			t.Errorf("%s: got %d %v", name, code, out)
		}
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.requests != 0 {
		t.Errorf("FASHN saw %d requests for bad input", f.requests)
	}
}

func TestTryOnRefusedKey(t *testing.T) {
	f := newFakeFASHN(t, `{}`)
	f.run = func(w http.ResponseWriter) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"error":"UnauthorizedAccess","message":"bad key"}`))
	}
	_, out := postTryOn(t, tryOnServer(t, "fa-wrong", f.URL), tryOnBody("sofia"))
	if out["status"] != "failed" || out["code"] != "fashn_auth" || out["retryable"] != false {
		t.Fatalf("got %v", out)
	}
}

func TestTryOnDownloadsURLOutput(t *testing.T) {
	img := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "image/jpeg")
		_, _ = w.Write([]byte{0xff, 0xd8, 0xff})
	}))
	t.Cleanup(img.Close)
	f := newFakeFASHN(t, `{"id":"pred_1","status":"completed","output":["`+img.URL+`/out.jpg"],"error":null}`)
	_, out := postTryOn(t, tryOnServer(t, "fa-test", f.URL), tryOnBody("sofia"))
	if out["status"] != "done" || out["image"] != "data:image/jpeg;base64,/9j/" {
		t.Fatalf("got %v", out)
	}
}

// Two try-ons in flight take every slot; a third is turned away at once.
func TestTryOnBusyBeyondTwo(t *testing.T) {
	f := newFakeFASHN(t, `{}`)
	s := newServer(testCatalog(t), &countingCheckout{}, nil, t.TempDir()+"/log")
	s.tryon = newTryOn(tryOnConfig{APIKey: "fa-test", BaseURL: f.URL})
	for range tryOnConcurrent {
		s.tryon.slots <- struct{}{}
	}
	_, out := postTryOn(t, s.routes(), tryOnBody("sofia"))
	if out["status"] != "failed" || out["code"] != "busy" || out["retryable"] != true {
		t.Fatalf("got %v", out)
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.requests != 0 {
		t.Errorf("FASHN saw %d requests while busy", f.requests)
	}
}

func TestTryOnTimesOut(t *testing.T) {
	f := newFakeFASHN(t, `{"id":"pred_1","status":"processing","output":null,"error":null}`)
	s := newServer(testCatalog(t), &countingCheckout{}, nil, t.TempDir()+"/log")
	s.tryon = newTryOn(tryOnConfig{APIKey: "fa-test", BaseURL: f.URL, Poll: time.Millisecond, Timeout: 50 * time.Millisecond})
	_, out := postTryOn(t, s.routes(), tryOnBody("sofia"))
	if out["status"] != "failed" || out["code"] != "timeout" || out["retryable"] != true {
		t.Fatalf("got %v", out)
	}
}

func TestTryOnFoundProductAndGarment(t *testing.T) {
	shop, _ := newShop(t, map[string]string{"/shop/wrap-top": ldPage(wrapTopLD)})
	v := newFakeVision(t, visionPages("red wrap top", nil, shop.URL+"/shop/wrap-top"), `{"responses":[{}]}`)
	f := newFakeFASHN(t, `{"id":"pred_1","status":"completed","output":["`+testResult+`"],"error":null}`)
	s := identifyServer(t, "gv-test", v.URL, shop.Client())
	s.tryon = newTryOn(tryOnConfig{APIKey: "fa-test", BaseURL: f.URL, Poll: time.Millisecond, Timeout: 5 * time.Second})
	h := s.routes()
	found := postIdentify(t, h)
	if found.Status != "found" {
		t.Fatalf("identify: %+v", found)
	}
	item := found.Items[0]
	garmentPhoto := "data:image/png;base64,iVBORw0KGgo="

	for _, c := range []struct {
		name, body, dress, image, category string
	}{
		{"found id", tryOnBody(item.ID), item.ID, item.Image, "tops"},
		{"garment", `{"garment":"` + garmentPhoto + `","photo":"` + testPhoto + `"}`, "", garmentPhoto, "auto"},
	} {
		code, out := postTryOn(t, h, c.body)
		if code != http.StatusOK || out["status"] != "done" || out["dress"] != c.dress {
			t.Fatalf("%s: got %d %v", c.name, code, out)
		}
		f.mu.Lock()
		in, _ := f.runBody["inputs"].(map[string]any)
		f.mu.Unlock()
		if in["garment_image"] != c.image || in["category"] != c.category || in["garment_photo_type"] != "auto" || in["model_image"] != testPhoto {
			t.Errorf("%s: inputs = %v", c.name, in)
		}
	}

	code, out := postTryOn(t, h, `{"dress":"sofia","garment":"`+garmentPhoto+`","photo":"`+testPhoto+`"}`)
	if code != http.StatusBadRequest || out["code"] != "bad_request" {
		t.Errorf("both: got %d %v", code, out)
	}
}
