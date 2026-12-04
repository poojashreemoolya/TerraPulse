
CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS community_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_id INTEGER,
    report_type TEXT NOT NULL
        CHECK (report_type IN ('heat', 'waterlogging', 'flood')),
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    severity TEXT NOT NULL
        CHECK (severity IN ('low', 'medium', 'high')),
    description TEXT,
    photo_url TEXT,
    verification_status TEXT DEFAULT 'unverified'
        CHECK (verification_status IN (
            'unverified',
            'under_review',
            'community_corroborated',
            'verified',
            'resolved'
        )),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (location_id) REFERENCES locations(id)
);

CREATE TABLE IF NOT EXISTS risk_assessments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_id INTEGER NOT NULL,
    risk_type TEXT NOT NULL
        CHECK (risk_type IN ('heat', 'flood')),
    risk_score REAL NOT NULL
        CHECK (risk_score >= 0 AND risk_score <= 100),
    risk_level TEXT NOT NULL,
    assessment_details TEXT,
    assessed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (location_id) REFERENCES locations(id)
);

CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_id INTEGER,
    alert_type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    severity TEXT NOT NULL,
    issued_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME,
    FOREIGN KEY (location_id) REFERENCES locations(id)
);

CREATE INDEX IF NOT EXISTS idx_risk_assessments_location_assessed
    ON risk_assessments(location_id, assessed_at);

CREATE INDEX IF NOT EXISTS idx_community_reports_location_created
    ON community_reports(location_id, created_at);

CREATE INDEX IF NOT EXISTS idx_community_reports_verification
    ON community_reports(verification_status);

CREATE INDEX IF NOT EXISTS idx_alerts_location_expiry
    ON alerts(location_id, expires_at);
