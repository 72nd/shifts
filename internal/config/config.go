package config

import (
	"errors"
	"fmt"
	"os"
	"reflect"
	"strconv"
	"strings"
	"time"

	"github.com/BurntSushi/toml"
)

// Config holds all configuration values for the application
type Config struct {
	// Server configuration
	Host string `toml:"host"`
	Port int    `toml:"port"`

	// Database configuration
	DBPath string `toml:"db_path"`

	// Logging configuration
	LogLevel string `toml:"log_level"`

	// Metrics configuration
	MetricsEnabled bool   `toml:"metrics_enabled"`
	MetricsHost    string `toml:"metrics_host"`
	MetricsPort    int    `toml:"metrics_port"`

	// UI: default shift plan view when URL and localStorage do not specify one ("list" or "timetable")
	DefaultView string `toml:"default_view"`

	// Default IANA time zone for new plans and start value for migrating existing plans
	Timezone string `toml:"timezone"`

	// Live updates via Server-Sent Events; nil (key missing) means enabled
	RealtimeEnabled *bool `toml:"realtime_enabled"`

	// Abuse protection of the open endpoints (see README)
	ClientIPHeader string `toml:"client_ip_header"` // header with the client address behind a reverse proxy; empty = connection address
	PlansPerHour   int    `toml:"plans_per_hour"`   // plan creations per client address and hour; 0 = unlimited
	JoinsPerMinute int    `toml:"joins_per_minute"` // participant sign-ups per client address and minute; 0 = unlimited

	// Exposed interfaces
	APIDocsEnabled  bool   `toml:"api_docs_enabled"`  // API reference under /api-docs
	CORSAllowOrigin string `toml:"cors_allow_origin"` // Access-Control-Allow-Origin of the API; empty = no CORS headers

	// Operation behind an authenticating reverse proxy such as oauth2-proxy (see README)
	AuthProxyEnabled      bool   `toml:"auth_proxy_enabled"`
	AuthProxyUserHeader   string `toml:"auth_proxy_user_header"`   // request header with the user name
	AuthProxyLogoutURL    string `toml:"auth_proxy_logout_url"`    // target of the logout link
	AuthProxyDevUser      string `toml:"auth_proxy_dev_user"`      // development only: user name used when the header is missing
	AuthProxyActivityDays int    `toml:"auth_proxy_activity_days"` // days the activity log keeps its entries; 0 = until the plan is deleted
}

// RealtimeOn reports whether live updates are enabled (default true).
func (c Config) RealtimeOn() bool {
	return c.RealtimeEnabled == nil || *c.RealtimeEnabled
}

// DefaultConfig returns a configuration with default values
func DefaultConfig() Config {
	return Config{
		Host:           "localhost",
		Port:           8080,
		DBPath:         "data/shifts.db",
		LogLevel:       "info",
		MetricsEnabled: false,
		MetricsHost:    "localhost",
		MetricsPort:    9090,
		DefaultView:    "timetable",
		Timezone:       "Europe/Berlin",

		PlansPerHour:   30,
		JoinsPerMinute: 120,
		APIDocsEnabled: true,

		AuthProxyUserHeader:   "X-Forwarded-Preferred-Username",
		AuthProxyLogoutURL:    "/oauth2/sign_out",
		AuthProxyActivityDays: 60,
	}
}

// NormalizeDefaultView sets DefaultView to "timetable" if empty and validates it is "list", "chrono", "timetable" or "timeline".
func (c *Config) NormalizeDefaultView() error {
	if c.DefaultView == "" {
		c.DefaultView = "timetable"
		return nil
	}
	if c.DefaultView != "list" && c.DefaultView != "chrono" && c.DefaultView != "timetable" && c.DefaultView != "timeline" {
		return fmt.Errorf("invalid default_view %q: must be %q, %q, %q or %q", c.DefaultView, "list", "chrono", "timetable", "timeline")
	}
	return nil
}

// NormalizeTimezone sets Timezone to "Europe/Berlin" if empty and loads the zone.
func (c *Config) NormalizeTimezone() (*time.Location, error) {
	if c.Timezone == "" {
		c.Timezone = "Europe/Berlin"
	}
	loc, err := time.LoadLocation(c.Timezone)
	if err != nil {
		return nil, fmt.Errorf("invalid timezone %q: %w", c.Timezone, err)
	}
	return loc, nil
}

// EnvPrefix is prepended to the upper-cased TOML key to form the environment variable name
// (e.g. db_path -> SHIFTS_DB_PATH).
const EnvPrefix = "SHIFTS_"

// LoadConfig builds the configuration from defaults, the optional TOML file and the
// environment (later sources win). With an empty path, "config.toml" in the current
// directory is used if it exists; a missing file is then not an error. An explicitly
// given path must exist.
func LoadConfig(path string) (Config, error) {
	config := DefaultConfig()

	explicit := path != ""
	if !explicit {
		path = "config.toml"
	}
	if _, err := toml.DecodeFile(path, &config); err != nil {
		if explicit || !errors.Is(err, os.ErrNotExist) {
			return config, fmt.Errorf("failed to read config file: %w", err)
		}
	}

	if err := applyEnv(&config); err != nil {
		return config, err
	}
	return config, nil
}

// applyEnv overrides every field of c whose SHIFTS_<TOML KEY> variable is set.
// Supported field types: string, int, bool and *bool. Unparsable values are an error.
func applyEnv(c *Config) error {
	v := reflect.ValueOf(c).Elem()
	t := v.Type()
	for i := 0; i < t.NumField(); i++ {
		key := t.Field(i).Tag.Get("toml")
		name := EnvPrefix + strings.ToUpper(key)
		raw, ok := os.LookupEnv(name)
		if !ok || raw == "" {
			continue
		}
		f := v.Field(i)
		switch f.Kind() {
		case reflect.String:
			f.SetString(raw)
		case reflect.Int:
			n, err := strconv.Atoi(raw)
			if err != nil {
				return fmt.Errorf("invalid %s %q: not an integer", name, raw)
			}
			f.SetInt(int64(n))
		case reflect.Bool:
			b, err := strconv.ParseBool(raw)
			if err != nil {
				return fmt.Errorf("invalid %s %q: not a boolean", name, raw)
			}
			f.SetBool(b)
		case reflect.Ptr:
			if f.Type().Elem().Kind() != reflect.Bool {
				return fmt.Errorf("unsupported config type for %s", key)
			}
			b, err := strconv.ParseBool(raw)
			if err != nil {
				return fmt.Errorf("invalid %s %q: not a boolean", name, raw)
			}
			f.Set(reflect.ValueOf(&b))
		default:
			return fmt.Errorf("unsupported config type for %s", key)
		}
	}
	return nil
}

// SaveConfig saves the configuration to a TOML file
func SaveConfig(path string, config Config) error {
	if err := toml.NewEncoder(os.Stdout).Encode(config); err != nil {
		return fmt.Errorf("failed to marshal config: %w", err)
	}

	if err := toml.NewEncoder(os.Stdout).Encode(config); err != nil {
		return fmt.Errorf("failed to write config file: %w", err)
	}

	return nil
}
