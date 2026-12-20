CREATE TABLE assessments (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES user(id), journey_id TEXT NOT NULL REFERENCES journeys(id), fingerprint TEXT NOT NULL UNIQUE, facts TEXT NOT NULL, result TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE claims (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES user(id), journey_id TEXT NOT NULL UNIQUE REFERENCES journeys(id), status TEXT NOT NULL, letter TEXT NOT NULL, submitted_at TEXT, claimed_minor INTEGER, accepted_minor INTEGER, currency TEXT, assessment_id TEXT REFERENCES assessments(id));
CREATE TABLE claim_events (id TEXT PRIMARY KEY, claim_id TEXT NOT NULL REFERENCES claims(id), status TEXT NOT NULL, note TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX claim_events_claim ON claim_events(claim_id);
