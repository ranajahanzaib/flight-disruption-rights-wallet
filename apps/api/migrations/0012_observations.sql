CREATE TABLE flight_observations (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES user(id), journey_id TEXT NOT NULL REFERENCES journeys(id), source TEXT NOT NULL, observed_at TEXT NOT NULL, payload TEXT NOT NULL, UNIQUE(journey_id, source, observed_at));
CREATE INDEX observations_journey ON flight_observations(journey_id);
