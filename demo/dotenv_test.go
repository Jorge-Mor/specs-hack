package main

import (
	"os"
	"path/filepath"
	"testing"
)

// unsetForTest clears key for this test and restores it afterwards.
func unsetForTest(t *testing.T, key string) {
	t.Setenv(key, "")
	os.Unsetenv(key)
}

func TestDotEnvReadsKeysAndKeepsTheShellsValues(t *testing.T) {
	for _, k := range []string{"DOTENV_PLAIN", "DOTENV_QUOTED", "DOTENV_EXPORTED", "DOTENV_COMMENTED", "DOTENV_EMPTY"} {
		unsetForTest(t, k)
	}
	t.Setenv("DOTENV_SHELL", "from-shell")
	path := filepath.Join(t.TempDir(), ".env")
	os.WriteFile(path, []byte(`# the mirror
DOTENV_PLAIN=fa_abc123
DOTENV_QUOTED = "has # and spaces"
export DOTENV_EXPORTED='single'
DOTENV_COMMENTED=value # note
DOTENV_EMPTY=
DOTENV_SHELL=from-file
`), 0o600)

	set, err := loadDotEnv(path)
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]string{
		"DOTENV_PLAIN":     "fa_abc123",
		"DOTENV_QUOTED":    "has # and spaces",
		"DOTENV_EXPORTED":  "single",
		"DOTENV_COMMENTED": "value",
		"DOTENV_EMPTY":     "",
		"DOTENV_SHELL":     "from-shell",
	}
	for k, v := range want {
		if got := os.Getenv(k); got != v {
			t.Errorf("%s = %q, want %q", k, got, v)
		}
	}
	if len(set) != 5 {
		t.Errorf("set %v, want the five keys not already in the environment", set)
	}
}

func TestDotEnvRejectsALineThatIsNotKeyValue(t *testing.T) {
	path := filepath.Join(t.TempDir(), ".env")
	os.WriteFile(path, []byte("FASHN_API_KEY fa_abc123\n"), 0o600)
	if _, err := loadDotEnv(path); err == nil {
		t.Fatal("want an error for a line without =")
	}
}

func TestDotEnvMissingFileIsFine(t *testing.T) {
	set, err := loadDotEnv(filepath.Join(t.TempDir(), ".env"))
	if err != nil || set != nil {
		t.Fatalf("got %v, %v", set, err)
	}
}
