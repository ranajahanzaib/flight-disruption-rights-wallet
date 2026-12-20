CREATE TABLE api_keys (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES user(id), hash TEXT NOT NULL UNIQUE, label TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX api_keys_owner ON api_keys(owner_id);
CREATE TABLE rate_windows (key_id TEXT NOT NULL, window INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(key_id, window));
