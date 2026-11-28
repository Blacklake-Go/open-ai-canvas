package database

import (
	"testing"
	"time"

	"yingce/backend/internal/model"
)

func TestSupDanceConnectMigrationFrom113(t *testing.T) {
	db, err := Open(Config{Driver: "sqlite", DSN: "file:connect-v114?mode=memory&cache=shared"})
	if err != nil {
		t.Fatal(err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = sqlDB.Close() })
	if err := db.AutoMigrate(&schemaMigration{}); err != nil {
		t.Fatal(err)
	}
	for _, entry := range schemaMigrations {
		if entry.version >= 114 {
			break
		}
		if err := db.Create(&schemaMigration{Version: entry.version, Name: entry.name, Checksum: entry.checksum, AppliedAt: time.Now().UTC()}).Error; err != nil {
			t.Fatal(err)
		}
	}
	if err := db.Exec("CREATE TABLE tasks (id TEXT PRIMARY KEY, created_at DATETIME)").Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Exec("INSERT INTO tasks (id, created_at) VALUES (?, ?)", "historical", time.Now().UTC()).Error; err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		if err := MigrateSchema(db); err != nil {
			t.Fatalf("migration run %d: %v", i, err)
		}
	}
	if !db.Migrator().HasTable(&model.SupDanceConnectAcquisition{}) || !db.Migrator().HasIndex(&model.Task{}, "idx_tasks_connect_created") {
		t.Fatal("AI Connect table or task index missing")
	}
	var task model.Task
	if err := db.First(&task, "id = ?", "historical").Error; err != nil || task.ConnectPlatform != "" {
		t.Fatalf("historical task changed: id=%q platform=%q err=%v", task.ID, task.ConnectPlatform, err)
	}
}
