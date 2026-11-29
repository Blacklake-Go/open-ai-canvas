package repository

import (
	"time"

	"gorm.io/gorm/clause"
	"yingce/backend/internal/model"
)

func (r *Repository) QueueMusicLyricAlignment(task *model.Task, retry bool) error {
	insert := r.db.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "id"}}, DoNothing: true}).Create(task)
	if insert.Error != nil || insert.RowsAffected != 0 || !retry {
		return insert.Error
	}
	return r.db.Model(&model.Task{}).
		Where("id = ? AND user_id = ? AND type = ? AND status IN ?", task.ID, task.UserID, task.Type,
			[]model.TaskStatus{model.TaskStatusFailed, model.TaskStatusCancelled}).
		Updates(map[string]any{
			"status": model.TaskStatusQueued, "stage": task.Stage, "progress": 0, "error": "",
			"started_at": nil, "completed_at": nil, "next_poll_at": nil, "lease_expires_at": nil,
			"lease_owner": "", "updated_at": time.Now(),
		}).Error
}
