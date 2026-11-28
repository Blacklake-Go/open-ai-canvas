package app

import (
	"context"
	"log/slog"
	"time"

	"yingce/backend/internal/kernel"
	"yingce/backend/internal/model"
	"yingce/backend/internal/supdance/connectorigin"
)

func (s *Service) SupDanceConnectOrigin(cookie string) connectorigin.Touch {
	if len(cookie) == 0 || len(cookie) > 160 {
		return connectorigin.Touch{}
	}
	key, err := s.settingsEncryptionKey()
	if err != nil {
		slog.Warn("AI Connect referral signing key unavailable")
		return connectorigin.Touch{}
	}
	return connectorigin.Verify(cookie, key, time.Now())
}

func (s *Service) SupDanceConnectOriginCookie(existing, platform, surface string) (string, error) {
	if !connectorigin.ValidPlatform(platform) || !connectorigin.ValidSurface(surface) {
		return "", kernel.BadAuthRequest("无效的 AI Connect 来源")
	}
	key, err := s.settingsEncryptionKey()
	if err != nil {
		return "", err
	}
	now := time.Now()
	if connectorigin.Verify(existing, key, now).Platform != "" {
		return "", nil
	}
	return connectorigin.Sign(connectorigin.Touch{Platform: platform, Surface: surface, At: now}, key), nil
}

type ConnectChannelMetrics struct {
	Platform               string           `json:"platform"`
	Registrations          int64            `json:"registrations"`
	RegistrationsBySurface map[string]int64 `json:"registrationsBySurface"`
	PurchaseCompleted      int64            `json:"purchaseCompleted"`
	Purchasers             int64            `json:"purchasers"`
	RevenueMinorByCurrency map[string]int64 `json:"revenueMinorByCurrency"`
	GenerationCount        int64            `json:"generationCount"`
	GenerationCompleted    int64            `json:"generationCompleted"`
	GenerationSucceeded    int64            `json:"generationSucceeded"`
	GenerationFailed       int64            `json:"generationFailed"`
	FirstGenerationDone    int64            `json:"firstGenerationDone"`
	FirstGenerationPassed  int64            `json:"firstGenerationPassed"`
}

type ConnectOverview struct {
	From      time.Time                `json:"from"`
	To        time.Time                `json:"to"`
	Platforms []*ConnectChannelMetrics `json:"platforms"`
	Host      *ConnectHostSnapshot     `json:"host"`
}

func (s *Service) AdminSupDanceConnect(ctx context.Context, actor *model.User, from, to string) (*ConnectOverview, error) {
	if err := s.RequireAdmin(actor); err != nil {
		return nil, err
	}
	today := time.Now().UTC().Truncate(24 * time.Hour)
	if from == "" && to == "" {
		from, to = today.AddDate(0, 0, -29).Format(time.DateOnly), today.Format(time.DateOnly)
	}
	start, startErr := time.Parse(time.DateOnly, from)
	last, endErr := time.Parse(time.DateOnly, to)
	if startErr != nil || endErr != nil || last.Before(start) || last.After(today) || last.After(start.AddDate(0, 0, 92)) {
		return nil, kernel.BadAuthRequest("AI Connect 日期区间无效")
	}
	end := last.AddDate(0, 0, 1)
	facts, err := s.repo.SupDanceConnectFacts(ctx, start, end)
	if err != nil {
		return nil, err
	}
	result := &ConnectOverview{From: start, To: end, Host: s.connectHostSnapshot()}
	rows := make(map[string]*ConnectChannelMetrics)
	for _, id := range connectorigin.Platforms() {
		row := &ConnectChannelMetrics{Platform: id, RevenueMinorByCurrency: make(map[string]int64), RegistrationsBySurface: make(map[string]int64)}
		rows[id] = row
		result.Platforms = append(result.Platforms, row)
	}
	for _, fact := range facts.Registration {
		row := rows[fact.Platform]
		row.Registrations += fact.Count
		row.RegistrationsBySurface[fact.Surface] = fact.Count
	}
	for _, fact := range facts.Generation {
		row := rows[fact.Platform]
		row.GenerationCount, row.GenerationCompleted = fact.Submitted, fact.Completed
		row.GenerationSucceeded, row.GenerationFailed = fact.Succeeded, fact.Failed
		row.FirstGenerationDone, row.FirstGenerationPassed = fact.FirstDone, fact.FirstPassed
	}
	for _, fact := range facts.Purchases {
		rows[fact.Platform].PurchaseCompleted, rows[fact.Platform].Purchasers = fact.Orders, fact.Purchasers
	}
	for _, fact := range facts.Revenue {
		rows[fact.Platform].RevenueMinorByCurrency[fact.Currency] = fact.AmountMinor
	}
	return result, nil
}
