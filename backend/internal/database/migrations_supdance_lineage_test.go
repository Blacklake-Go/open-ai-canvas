package database

import (
	"testing"
	"time"
)

func TestSupDanceAppliedSchema83SurvivesUpstreamUpgrade(t *testing.T) {
	db, err := Open(Config{Driver: "sqlite", DSN: "file:supdance-schema-lineage?mode=memory&cache=shared"})
	if err != nil {
		t.Fatal(err)
	}
	if err := db.AutoMigrate(&schemaMigration{}); err != nil {
		t.Fatal(err)
	}
	legacy := schemaMigration{Version: 83, Name: "token_context_price_bands", Checksum: "sha256:token-context-price-bands-v83-20261106", AppliedAt: time.Date(2026, 11, 5, 19, 0, 0, 0, time.UTC)}
	if err := db.Create(&legacy).Error; err != nil {
		t.Fatal(err)
	}
	if err := MigrateSchema(db); err != nil {
		t.Fatalf("upgrade rejected the already-applied SupDance history: %v", err)
	}
	var preserved schemaMigration
	if err := db.First(&preserved, "version = ?", 83).Error; err != nil {
		t.Fatal(err)
	}
	if preserved.Name != legacy.Name || preserved.Checksum != legacy.Checksum || !preserved.AppliedAt.Equal(legacy.AppliedAt) {
		t.Fatalf("applied schema 83 was rewritten: %#v", preserved)
	}
	for version, name := range map[int64]string{
		84:  "skill_admin_edits",
		85:  "token_price_rules",
		86:  "pose_library",
		87:  "ark_asset_groups",
		88:  "inspiration_feed",
		89:  "reference_video_billing",
		90:  "reference_video_cost_price",
		91:  "drama_draft_form",
		92:  "email_logs_and_notifications",
		93:  "drama_reference_controls",
		100: "site_traffic_events",
		101: "agent_mcp_connections",
		102: "creation_conversation_history",
		103: "wechat_oauth",
		104: "mcp_tenant_boundaries",
		105: "agent_storage_limits",
		106: "supdance_email_center",
		107: "email_user_locales",
		113: "cloud_agent_history_archives",
		114: "supdance_connect_attribution",
		115: "redeem_batch_limits_and_capability_pools",
		116: "drama_cast_category",
		117: "drama_episode_rewrite_review",
		118: "api_log_protocol_snapshot",
		119: "drama_episode_novel_dialogue_mode",
		120: "drama_episode_source_windows",
		121: "drama_settings_presets",
		122: "drama_video_edit_points",
		123: "creative_mcp_market_templates",
	} {
		var record schemaMigration
		if err := db.First(&record, "version = ?", version).Error; err != nil || record.Name != name {
			t.Fatalf("upstream migration %s was not applied at %d: %#v, %v", name, version, record, err)
		}
	}
	if err := RequireSchemaVersion(db); err != nil {
		t.Fatal(err)
	}
}
