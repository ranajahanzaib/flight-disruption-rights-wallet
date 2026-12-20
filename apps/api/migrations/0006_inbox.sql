CREATE TABLE inbox_aliases (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL UNIQUE REFERENCES user(id), token_hash TEXT NOT NULL UNIQUE);
CREATE TABLE booking_inbox (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES user(id), digest TEXT NOT NULL UNIQUE, extracted TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX booking_inbox_owner ON booking_inbox(owner_id);
