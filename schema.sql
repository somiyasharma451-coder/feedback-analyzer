-- Feedback Aggregation Database Schema
-- This schema stores feedback from multiple sources with analysis results

CREATE TABLE IF NOT EXISTS feedback (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL, -- 'support', 'discord', 'github', 'email', 'twitter', 'forum'
    title TEXT,
    content TEXT NOT NULL,
    author TEXT,
    url TEXT,
    created_at INTEGER NOT NULL, -- Unix timestamp
    sentiment_score REAL, -- -1 (negative) to 1 (positive)
    sentiment_label TEXT, -- 'positive', 'neutral', 'negative'
    urgency_score INTEGER, -- 1 (low) to 5 (critical)
    value_score INTEGER, -- 1 (low) to 5 (high)
    themes TEXT, -- JSON array of extracted themes
    summary TEXT, -- AI-generated summary
    embedding_id TEXT, -- Reference to vectorize index
    metadata TEXT -- JSON object for additional data
);

CREATE INDEX IF NOT EXISTS idx_source ON feedback(source);
CREATE INDEX IF NOT EXISTS idx_created_at ON feedback(created_at);
CREATE INDEX IF NOT EXISTS idx_sentiment ON feedback(sentiment_label);
CREATE INDEX IF NOT EXISTS idx_urgency ON feedback(urgency_score);

-- Aggregated statistics table for caching
CREATE TABLE IF NOT EXISTS feedback_stats (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL, -- YYYY-MM-DD format
    source TEXT,
    total_count INTEGER,
    positive_count INTEGER,
    neutral_count INTEGER,
    negative_count INTEGER,
    avg_urgency REAL,
    avg_value REAL,
    top_themes TEXT, -- JSON array
    updated_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_stats_date ON feedback_stats(date);
CREATE INDEX IF NOT EXISTS idx_stats_source ON feedback_stats(source);

