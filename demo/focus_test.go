package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// twoTone is a 200×100 PNG data URI: red on the left half, blue on the right.
func twoTone(t *testing.T) string {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 200, 100))
	for y := range 100 {
		for x := range 200 {
			c := color.RGBA{R: 255, A: 255}
			if x >= 100 {
				c = color.RGBA{B: 255, A: 255}
			}
			img.SetRGBA(x, y, c)
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return "data:image/png;base64," + base64.StdEncoding.EncodeToString(buf.Bytes())
}

func decodeURI(t *testing.T, uri string) image.Image {
	t.Helper()
	raw, err := base64.StdEncoding.DecodeString(uri[strings.IndexByte(uri, ',')+1:])
	if err != nil {
		t.Fatal(err)
	}
	img, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		t.Fatal(err)
	}
	return img
}

// mostlyBlue reports whether a pixel of a JPEG crop came from the blue half.
func mostlyBlue(c color.Color) bool {
	r, _, b, _ := c.RGBA()
	return b > 0xc000 && r < 0x4000
}

func TestCropPhotoCutsTheFocusOut(t *testing.T) {
	crop, err := cropPhoto(twoTone(t), focus{X: 0.75, Y: 0.5, W: 0.5, H: 1})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(crop, "data:image/jpeg;base64,") {
		t.Fatalf("crop is not a JPEG data URI: %.40s", crop)
	}
	img := decodeURI(t, crop)
	if b := img.Bounds(); b.Dx() != 100 || b.Dy() != 100 {
		t.Fatalf("crop is %dx%d, want 100x100", b.Dx(), b.Dy())
	}
	for _, p := range []image.Point{{5, 5}, {50, 50}, {95, 95}} {
		if !mostlyBlue(img.At(p.X, p.Y)) {
			t.Errorf("pixel %v = %v, want the blue half", p, img.At(p.X, p.Y))
		}
	}
}

func TestCropPhotoMovesAFocusBackInsideThePhoto(t *testing.T) {
	// Centred on the right edge: half of it would fall outside.
	crop, err := cropPhoto(twoTone(t), focus{X: 1, Y: 0.5, W: 0.4, H: 0.6})
	if err != nil {
		t.Fatal(err)
	}
	img := decodeURI(t, crop)
	if b := img.Bounds(); b.Dx() != 80 || b.Dy() != 60 {
		t.Fatalf("crop is %dx%d, want 80x60", b.Dx(), b.Dy())
	}
	if !mostlyBlue(img.At(40, 30)) {
		t.Errorf("centre = %v, want the blue half", img.At(40, 30))
	}
}

func TestCropPhotoRefusesATinyFocusAndABrokenPhoto(t *testing.T) {
	if _, err := cropPhoto(twoTone(t), focus{X: 0.5, Y: 0.5, W: 0.1, H: 0.1}); err == nil {
		t.Error("a 20x10 focus was accepted")
	}
	if _, err := cropPhoto(testPhoto, focus{X: 0.5, Y: 0.5, W: 0.5, H: 0.5}); err == nil {
		t.Error("a truncated JPEG was cropped")
	}
}

func TestIdentifySendsTheFocusAsASecondImage(t *testing.T) {
	v := newFakeVision(t, `{"responses":[{},{}]}`, `{"responses":[{}]}`)
	s := identifyServer(t, "k", v.URL, http.DefaultClient)
	body, _ := json.Marshal(map[string]any{"photo": twoTone(t), "focus": focus{X: 0.75, Y: 0.5, W: 0.5, H: 1}})
	rec := httptest.NewRecorder()
	s.routes().ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/identify", bytes.NewReader(body)))
	if rec.Code != http.StatusOK {
		t.Fatalf("HTTP %d: %s", rec.Code, rec.Body.String())
	}
	v.mu.Lock()
	defer v.mu.Unlock()
	if len(v.bodies) == 0 {
		t.Fatal("Vision was never called")
	}
	var sent struct {
		Requests []struct {
			Image struct {
				Content string `json:"content"`
			} `json:"image"`
		} `json:"requests"`
	}
	if err := json.Unmarshal([]byte(v.bodies[0]), &sent); err != nil {
		t.Fatal(err)
	}
	if len(sent.Requests) != 2 {
		t.Fatalf("Vision got %d images, want the photo and its focus", len(sent.Requests))
	}
	crop := decodeURI(t, "data:image/jpeg;base64,"+sent.Requests[1].Image.Content)
	if b := crop.Bounds(); b.Dx() != 100 || b.Dy() != 100 || !mostlyBlue(crop.At(50, 50)) {
		t.Errorf("second image is %dx%d with centre %v, want the 100x100 blue half", b.Dx(), b.Dy(), crop.At(50, 50))
	}
}

func TestIdentifyRejectsABadFocus(t *testing.T) {
	s := identifyServer(t, "k", "http://127.0.0.1:1", http.DefaultClient)
	for name, body := range map[string]string{
		"zero size":         `{"photo":"` + testPhoto + `","focus":{"x":0.5,"y":0.5,"w":0,"h":0.5}}`,
		"outside":           `{"photo":"` + testPhoto + `","focus":{"x":1.5,"y":0.5,"w":0.5,"h":0.5}}`,
		"with a cutout":     `{"photo":"` + testPhoto + `","cutout":"` + testPhoto + `","focus":{"x":0.5,"y":0.5,"w":0.5,"h":0.5}}`,
		"uncroppable photo": `{"photo":"` + testPhoto + `","focus":{"x":0.5,"y":0.5,"w":0.5,"h":0.5}}`,
	} {
		rec := httptest.NewRecorder()
		s.routes().ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/identify", strings.NewReader(body)))
		if rec.Code != http.StatusBadRequest {
			t.Errorf("%s: HTTP %d, want 400: %s", name, rec.Code, rec.Body.String())
		}
	}
}
