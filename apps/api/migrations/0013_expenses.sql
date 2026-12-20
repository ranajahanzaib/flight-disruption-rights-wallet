CREATE TABLE expenses (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES user(id), journey_id TEXT NOT NULL REFERENCES journeys(id), category TEXT NOT NULL, amount_minor INTEGER NOT NULL, currency TEXT NOT NULL, date TEXT NOT NULL, status TEXT NOT NULL, reason TEXT NOT NULL, receipt_id TEXT REFERENCES evidence(id));
CREATE INDEX expenses_journey ON expenses(owner_id,journey_id);
