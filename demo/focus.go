package main

import (
	"bytes"
	"encoding/base64"
	"errors"
	"image"
	"image/jpeg"
	_ "image/png" // photos arrive as JPEG or PNG
	"strings"
)

// focus is the part of a photo to look at, as fractions of its width and
// height: X and Y are the centre, W and H the size. The browser cuts the
// garment out itself and sends that; the glasses have no model to do it
// with, so they send the whole camera frame and where the wearer was
// looking, and the server crops.
type focus struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
	W float64 `json:"w"`
	H float64 `json:"h"`
}

func (f focus) valid() bool {
	return f.W > 0 && f.W <= 1 && f.H > 0 && f.H <= 1 && f.X >= 0 && f.X <= 1 && f.Y >= 0 && f.Y <= 1
}

// minFocusSide is the shortest crop, in pixels, worth sending to recognition.
const minFocusSide = 32

// cropPhoto returns the focus of photo (a data URI) as a JPEG data URI. A
// focus that runs over an edge is moved inside the photo, not shrunk.
func cropPhoto(photo string, f focus) (string, error) {
	i := strings.IndexByte(photo, ',')
	if i < 0 {
		return "", errors.New("not a data URI")
	}
	raw, err := base64.StdEncoding.DecodeString(photo[i+1:])
	if err != nil {
		return "", err
	}
	img, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		return "", err
	}
	b := img.Bounds()
	w := int(f.W*float64(b.Dx()) + 0.5)
	h := int(f.H*float64(b.Dy()) + 0.5)
	if w < minFocusSide || h < minFocusSide {
		return "", errors.New("the focus is too small")
	}
	x := b.Min.X + int(f.X*float64(b.Dx())+0.5) - w/2
	y := b.Min.Y + int(f.Y*float64(b.Dy())+0.5) - h/2
	x = min(max(x, b.Min.X), b.Max.X-w)
	y = min(max(y, b.Min.Y), b.Max.Y-h)
	sub, ok := img.(interface {
		SubImage(image.Rectangle) image.Image
	})
	if !ok {
		return "", errors.New("this image can't be cropped")
	}
	var out bytes.Buffer
	if err := jpeg.Encode(&out, sub.SubImage(image.Rect(x, y, x+w, y+h)), &jpeg.Options{Quality: 88}); err != nil {
		return "", err
	}
	return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(out.Bytes()), nil
}
