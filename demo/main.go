// Command demo serves the dress-in-the-painting rehearsal: a browser
// prototype of the Lens interaction and the checkout API the Lens will call.
package main

import (
	"embed"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"strconv"
	"time"
)

//go:embed web
var embeddedWeb embed.FS

//go:embed product.json
var productJSON []byte

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func main() {
	log.SetFlags(log.Ltime)
	product, err := parseProduct(productJSON)
	if err != nil {
		log.Fatal(err)
	}

	var checkout Checkout
	switch mode := env("CHECKOUT", "fixture"); mode {
	case "fixture":
		ms, err := strconv.Atoi(env("FIXTURE_DELAY_MS", "900"))
		if err != nil || ms < 0 {
			log.Fatalf("FIXTURE_DELAY_MS must be a non-negative integer")
		}
		checkout = newFixtureCheckout(product, time.Duration(ms)*time.Millisecond)
	case "practice":
		customer := Customer{
			Name:  env("DEMO_CUSTOMER_NAME", "Jorge Moreno"),
			Email: env("DEMO_CUSTOMER_EMAIL", "specs-demo@example.com"),
			Phone: env("DEMO_CUSTOMER_PHONE", "+32470000000"),
			Address: CustomerAddress{
				Street: "Rue Bara 175", City: "Brussels", State: "Brussels-Capital", ZipCode: "1070", Country: "BE",
			},
		}
		checkout, err = newOpheliaCheckout(
			env("OPHELIA_BASE_URL", "https://api.opheliaos.com"),
			os.Getenv("OPHELIA_API_KEY"),
			env("OPHELIA_PRODUCT_URL", "https://opheliapractice.com/shop/practice-day-pack"),
			env("OPHELIA_PRACTICE_TIMING", "fast"),
			customer,
		)
		if err != nil {
			log.Fatal(err)
		}
	default:
		log.Fatalf("CHECKOUT must be fixture or practice, got %q", mode)
	}

	// Serve web/ from disk when run from this folder, so edits show on
	// reload; the embedded copy keeps a built binary self-contained.
	var web fs.FS
	if _, err := os.Stat("web/index.html"); err == nil {
		web = os.DirFS("web")
	} else {
		web, _ = fs.Sub(embeddedWeb, "web")
	}

	host := env("HOST", "127.0.0.1")
	port := env("PORT", "8026")
	srv := &http.Server{
		Addr:              net.JoinHostPort(host, port),
		Handler:           newServer(product, checkout, web, env("REHEARSAL_LOG", "rehearsals.jsonl")).routes(),
		ReadHeaderTimeout: 10 * time.Second,
	}
	ln, err := net.Listen("tcp", srv.Addr)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("Dress demo · %s\n", checkout.Label())
	fmt.Printf("  open http://localhost:%s\n", port)
	if host == "0.0.0.0" {
		for _, ip := range lanIPs() {
			fmt.Printf("  LAN  http://%s:%s\n", ip, port)
		}
	}
	log.Fatal(srv.Serve(ln))
}

func lanIPs() []string {
	var out []string
	addrs, _ := net.InterfaceAddrs()
	for _, a := range addrs {
		if n, ok := a.(*net.IPNet); ok && !n.IP.IsLoopback() && n.IP.To4() != nil {
			out = append(out, n.IP.String())
		}
	}
	return out
}
