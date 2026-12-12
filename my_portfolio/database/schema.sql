-- Deepak portfolio schema for TiDB / MySQL-compatible databases (v2).
-- In TiDB Cloud, select the database configured in TIDB_DATABASE (default: test)
-- before running this script. TiDB Cloud credentials are managed in its console;
-- this script creates application tables only and never creates a database user.
-- Safe to run again (IF NOT EXISTS). The app also creates any missing table on start-up.

-- The whole portfolio content (profile, projects, gallery list, layout...) as one JSON document.
CREATE TABLE IF NOT EXISTS portfolio_content (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  content JSON NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Admin login sessions (only a hash of the session token is stored).
CREATE TABLE IF NOT EXISTS portfolio_admin_sessions (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_admin_session_expiry (expires_at)
);

-- Uploaded profile photos, gallery photos and the résumé PDF (served at /media/<id>).
CREATE TABLE IF NOT EXISTS portfolio_media (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(180) NOT NULL DEFAULT '',
  mime VARCHAR(60) NOT NULL,
  size INT UNSIGNED NOT NULL DEFAULT 0,
  data MEDIUMBLOB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_media_created (created_at)
);

-- Small counters, e.g. résumé downloads / online views.
CREATE TABLE IF NOT EXISTS portfolio_counters (
  name VARCHAR(60) NOT NULL PRIMARY KEY,
  value BIGINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Messages sent through the website contact form (read them in Admin > Messages).
CREATE TABLE IF NOT EXISTS portfolio_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  message TEXT NOT NULL,
  ip VARCHAR(64) NOT NULL DEFAULT '',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_messages_created (created_at)
);
