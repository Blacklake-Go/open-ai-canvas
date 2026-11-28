package app

import (
	"encoding/json"
	"io"
	"log/slog"
	"os"
	"time"

	"yingce/backend/internal/supdance/connectorigin"
)

type ConnectRetention struct {
	Eligible int64 `json:"eligible"`
	Returned int64 `json:"returned"`
}

type ConnectHostActivity struct {
	Day7  ConnectRetention `json:"day7"`
	Day30 ConnectRetention `json:"day30"`
}

type ConnectHostMetrics struct {
	Platform                       string               `json:"platform"`
	PluginImpressions              *int64               `json:"pluginImpressions"`
	PluginInstalls                 *int64               `json:"pluginInstalls"`
	AuthStarted                    *int64               `json:"authStarted"`
	AuthCompleted                  *int64               `json:"authCompleted"`
	RegistrationConversion         *float64             `json:"registrationConversion"`
	Tools                          *ConnectHostActivity `json:"tools"`
	AcquisitionCostMinorByCurrency map[string]int64     `json:"acquisitionCostMinorByCurrency"`
}

type ConnectHostSnapshot struct {
	AsOf      int64                `json:"asOf"`
	Platforms []ConnectHostMetrics `json:"platforms"`
}

func (s *Service) connectHostSnapshot() *ConnectHostSnapshot {
	path := os.Getenv("SUPDANCE_CONNECT_HOST_METRICS_FILE")
	if path == "" {
		return nil
	}
	file, err := os.Open(path)
	if err != nil {
		slog.Warn("AI Connect host metrics unavailable")
		return nil
	}
	defer file.Close()
	const limit = 512 * 1024
	stat, err := file.Stat()
	if err != nil || !stat.Mode().IsRegular() || stat.Size() > limit {
		slog.Warn("AI Connect host metrics file invalid")
		return nil
	}
	var snapshot ConnectHostSnapshot
	contents, err := io.ReadAll(io.LimitReader(file, limit+1))
	if err != nil || len(contents) > limit || json.Unmarshal(contents, &snapshot) != nil || !snapshot.valid() {
		slog.Warn("AI Connect host metrics snapshot invalid")
		return nil
	}
	return &snapshot
}

func (s ConnectHostSnapshot) valid() bool {
	if s.AsOf <= 0 || s.AsOf > time.Now().Unix()+60 || len(s.Platforms) == 0 || len(s.Platforms) > len(connectorigin.Platforms()) {
		return false
	}
	seen := make(map[string]bool, len(s.Platforms))
	for _, metrics := range s.Platforms {
		if !connectorigin.ValidPlatform(metrics.Platform) || seen[metrics.Platform] {
			return false
		}
		seen[metrics.Platform] = true
		for _, count := range []*int64{metrics.PluginImpressions, metrics.PluginInstalls, metrics.AuthStarted, metrics.AuthCompleted} {
			if count != nil && *count < 0 {
				return false
			}
		}
		if rate := metrics.RegistrationConversion; rate != nil && (*rate < 0 || *rate > 1) {
			return false
		}
		if metrics.Tools != nil {
			for _, retention := range []ConnectRetention{metrics.Tools.Day7, metrics.Tools.Day30} {
				if retention.Returned < 0 || retention.Returned > retention.Eligible {
					return false
				}
			}
		}
		for currency, amount := range metrics.AcquisitionCostMinorByCurrency {
			if len(currency) != 3 || amount < 0 {
				return false
			}
			for _, ch := range currency {
				if ch < 'A' || ch > 'Z' {
					return false
				}
			}
		}
	}
	return true
}
