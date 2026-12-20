CREATE TABLE evidence (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, object_key TEXT NOT NULL, content_type TEXT NOT NULL);
CREATE INDEX evidence_owner ON evidence(owner_id);
CREATE TABLE reminders (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, due_at INTEGER NOT NULL, notified INTEGER NOT NULL DEFAULT 0);
CREATE INDEX reminders_due ON reminders(notified, due_at);
