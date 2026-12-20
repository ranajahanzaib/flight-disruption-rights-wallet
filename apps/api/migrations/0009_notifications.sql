CREATE TABLE notifications (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES user(id), reminder_id TEXT NOT NULL UNIQUE REFERENCES reminders(id), created_at INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0);
CREATE INDEX notifications_owner ON notifications(owner_id);
