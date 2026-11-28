package model

import "time"

// SupDanceConnectAcquisition records the first verified connector referral of a new account.
type SupDanceConnectAcquisition struct {
	UserID     string    `gorm:"primaryKey;size:36"`
	Platform   string    `gorm:"size:24;not null;index:idx_supdance_connect_acquired,priority:1"`
	Surface    string    `gorm:"size:24;not null"`
	TouchAt    time.Time `gorm:"not null"`
	AcquiredAt time.Time `gorm:"not null;index:idx_supdance_connect_acquired,priority:2"`
}

func (SupDanceConnectAcquisition) TableName() string { return "supdance_connect_acquisitions" }
