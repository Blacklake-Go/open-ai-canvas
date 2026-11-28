package repository

import (
	"context"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"yingce/backend/internal/model"
	"yingce/backend/internal/supdance/connectorigin"
)

func recordConnectAcquisition(tx *gorm.DB, user model.User, event *model.LoginLog) error {
	if event.Source != "registration" || !connectorigin.ValidPlatform(event.ConnectPlatform) ||
		!connectorigin.ValidSurface(event.ConnectSurface) || user.Role == model.UserRoleAdmin ||
		event.ConnectTouchAt.After(user.CreatedAt) || !event.ConnectTouchAt.Add(connectorigin.Lifetime).After(user.CreatedAt) {
		return nil
	}
	return tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&model.SupDanceConnectAcquisition{
		UserID: user.ID, Platform: event.ConnectPlatform, Surface: event.ConnectSurface,
		TouchAt: event.ConnectTouchAt.UTC(), AcquiredAt: user.CreatedAt.UTC(),
	}).Error
}

type ConnectCounts struct {
	Platform string
	Surface  string
	Count    int64
}

type ConnectGenerationSummary struct {
	Platform    string
	Submitted   int64
	Completed   int64
	Succeeded   int64
	Failed      int64
	FirstDone   int64
	FirstPassed int64
}

type ConnectPurchaseCounts struct {
	Platform   string
	Orders     int64
	Purchasers int64
}

type ConnectRevenue struct {
	Platform    string
	Currency    string
	AmountMinor int64
}

type ConnectFacts struct {
	Registration []ConnectCounts
	Generation   []ConnectGenerationSummary
	Purchases    []ConnectPurchaseCounts
	Revenue      []ConnectRevenue
}

func (r *Repository) SupDanceConnectFacts(ctx context.Context, start, end time.Time) (ConnectFacts, error) {
	var facts ConnectFacts
	db := r.db.WithContext(ctx)
	ids := connectorigin.Platforms()
	err := db.Model(&model.SupDanceConnectAcquisition{}).Select("platform, surface, COUNT(*) AS count").
		Where("platform IN ? AND acquired_at >= ? AND acquired_at < ?", ids, start, end).
		Group("platform, surface").Scan(&facts.Registration).Error
	if err != nil {
		return facts, err
	}
	// Rank against the entire prior account history for this connector. A later task cannot become a first generation by changing the filter.
	generationQuery := `
		WITH ranked AS (
			SELECT connect_platform, created_at, completed_at, status,
			       row_number() OVER (PARTITION BY connect_platform, user_id ORDER BY {created}, id) AS sequence
			FROM tasks
			WHERE connect_platform IN ? AND {created} < {boundary}
		)
		SELECT connect_platform AS platform, count(*) AS submitted,
		       sum(CASE WHEN {completed} < {boundary} AND status IN ('succeeded','failed','cancelled') THEN 1 ELSE 0 END) AS completed,
		       sum(CASE WHEN {completed} < {boundary} AND status = 'succeeded' THEN 1 ELSE 0 END) AS succeeded,
		       sum(CASE WHEN {completed} < {boundary} AND status = 'failed' THEN 1 ELSE 0 END) AS failed,
		       sum(CASE WHEN sequence = 1 AND {completed} < {boundary} AND status IN ('succeeded','failed','cancelled') THEN 1 ELSE 0 END) AS first_done,
		       sum(CASE WHEN sequence = 1 AND {completed} < {boundary} AND status = 'succeeded' THEN 1 ELSE 0 END) AS first_passed
		FROM ranked WHERE {created} >= {boundary} GROUP BY connect_platform
	`
	// SQLite stores offsets in timestamp strings. Compare actual instants for tasks and payments.
	timeSQL := func(operand string) string {
		if db.Dialector.Name() == "sqlite" {
			return "julianday(" + operand + ")"
		}
		return operand
	}
	dates := strings.NewReplacer("{created}", timeSQL("created_at"), "{completed}", timeSQL("completed_at"), "{boundary}", timeSQL("?"))
	err = db.Raw(dates.Replace(generationQuery), ids, end, end, end, end, end, end, start).Scan(&facts.Generation).Error
	if err != nil {
		return facts, err
	}
	// The payment ledger remains authoritative. Measure credited orders in their captured charge currency.
	payments := func() *gorm.DB {
		credited := timeSQL("orders.credited_at")
		boundary := timeSQL("?")
		return db.Table("payment_orders AS orders").
			Joins("JOIN supdance_connect_acquisitions AS acquisition ON acquisition.user_id = orders.user_id AND "+timeSQL("acquisition.acquired_at")+" <= "+timeSQL("orders.created_at")).
			Where("acquisition.platform IN ? AND orders.status = ? AND orders.provider_paid_at IS NOT NULL AND "+credited+" >= "+boundary+" AND "+credited+" < "+boundary,
				ids, model.PaymentOrderCredited, start, end)
	}
	if err := payments().Select("acquisition.platform, COUNT(*) AS orders, COUNT(DISTINCT orders.user_id) AS purchasers").
		Group("acquisition.platform").Scan(&facts.Purchases).Error; err != nil {
		return facts, err
	}
	const chargeCurrency = "CASE WHEN orders.charge_amount_fen > 0 AND orders.charge_currency <> '' THEN orders.charge_currency ELSE orders.currency END"
	const chargeAmount = "CASE WHEN orders.charge_amount_fen > 0 AND orders.charge_currency <> '' THEN orders.charge_amount_fen ELSE orders.amount_fen END"
	err = payments().Select("acquisition.platform, " + chargeCurrency + " AS currency, SUM(" + chargeAmount + ") AS amount_minor").
		Group("acquisition.platform, " + chargeCurrency).Scan(&facts.Revenue).Error
	return facts, err
}
