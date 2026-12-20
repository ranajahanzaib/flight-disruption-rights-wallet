CREATE TABLE airports (iata TEXT PRIMARY KEY, icao TEXT NOT NULL, name TEXT NOT NULL, city TEXT NOT NULL, country TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL, source TEXT NOT NULL, retrieved_at TEXT NOT NULL);
CREATE INDEX airports_city ON airports(city);
