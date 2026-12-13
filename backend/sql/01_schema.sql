-- =====================================================================
--  Pole Position - Formula 1 web project
--  Migration 001: database, tables, keys, indexes and read views
--  Target: MySQL 8.0+ (also runs on MariaDB 10.6+)
--  Engine: InnoDB   Charset: utf8mb4 / utf8mb4_unicode_ci
--
--  Run order:
--     mysql -u root -p < 01_schema.sql
--     mysql -u root -p < 02_seed.sql
--     mysql -u root -p < 03_triggers.sql
-- =====================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE DATABASE IF NOT EXISTS pole_position
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pole_position;

-- First installation into a fresh pole_position database only. Existing tables are not dropped.

-- ---------------------------------------------------------------------
-- 1. AUTHENTICATION AND AUTHORISATION
-- ---------------------------------------------------------------------

-- Lookup table: the three roles of the project (admin, staff, user).
CREATE TABLE roles (
  id          TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(20)  NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One account per person. role_id is the 1:N side of roles -> users.
CREATE TABLE users (
  id            BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  role_id       TINYINT UNSIGNED NOT NULL,
  name          VARCHAR(80)      NOT NULL,
  email         VARCHAR(190)     NOT NULL,
  password_hash VARCHAR(255)     NOT NULL,          -- bcrypt, never the plain password
  is_active     TINYINT(1)       NOT NULL DEFAULT 1,
  last_login_at DATETIME         NULL,
  created_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY ix_users_role (role_id),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_users_email CHECK (email LIKE '%_@_%._%')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Refresh tokens are stored as SHA-256 hashes, one row per issued token.
-- family_id groups the tokens produced by successive rotations of one login,
-- so a replayed (already rotated) token can revoke the whole family.
CREATE TABLE refresh_tokens (
  id             BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  user_id        BIGINT UNSIGNED  NOT NULL,
  token_hash     CHAR(64)         NOT NULL,
  family_id      CHAR(36)         NOT NULL,
  expires_at     DATETIME         NOT NULL,
  revoked_at     DATETIME         NULL,
  replaced_by_id BIGINT UNSIGNED  NULL,
  user_agent     VARCHAR(255)     NOT NULL DEFAULT '',
  ip_address     VARCHAR(45)      NOT NULL DEFAULT '',
  created_at     DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_refresh_token_hash (token_hash),
  KEY ix_refresh_user (user_id, revoked_at),
  KEY ix_refresh_family (family_id),
  KEY ix_refresh_expires (expires_at),
  CONSTRAINT fk_refresh_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_refresh_replaced FOREIGN KEY (replaced_by_id) REFERENCES refresh_tokens (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ---------------------------------------------------------------------
-- 2. CHAMPIONSHIP CATALOGUE
-- ---------------------------------------------------------------------

CREATE TABLE seasons (
  id         SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  year       SMALLINT UNSIGNED NOT NULL,
  name       VARCHAR(40)       NOT NULL,
  is_current TINYINT(1)        NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_seasons_year (year),
  CONSTRAINT ck_seasons_year CHECK (year BETWEEN 1950 AND 2100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE teams (
  id         SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(60)       NOT NULL,
  short_name VARCHAR(20)       NULL,
  country    VARCHAR(60)       NOT NULL,
  logo_url   VARCHAR(255)      NULL,
  created_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_teams_name (name),
  KEY ix_teams_country (country)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- full_name is a stored generated column: the API and the UI both read one
-- value, and it can never drift from first_name / last_name.
CREATE TABLE drivers (
  id            SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  first_name    VARCHAR(40)       NOT NULL,
  last_name     VARCHAR(40)       NOT NULL,
  full_name     VARCHAR(81)       GENERATED ALWAYS AS (CONCAT(first_name, ' ', last_name)) STORED,
  driver_number TINYINT UNSIGNED  NOT NULL,
  country       VARCHAR(60)       NOT NULL,
  date_of_birth DATE              NULL,
  photo_url     VARCHAR(255)      NULL,
  is_active     TINYINT(1)        NOT NULL DEFAULT 1,
  created_at    DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_drivers_number (driver_number),
  KEY ix_drivers_country (country),
  KEY ix_drivers_name (last_name, first_name),
  CONSTRAINT ck_drivers_number CHECK (driver_number BETWEEN 1 AND 99)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The seat of a driver in one season. A driver keeps the same row per season,
-- so a mid-season or between-season transfer is a new row, not an edit that
-- rewrites history. (season_id, driver_id) is the primary key.
CREATE TABLE driver_season_team (
  season_id  SMALLINT UNSIGNED NOT NULL,
  driver_id  SMALLINT UNSIGNED NOT NULL,
  team_id    SMALLINT UNSIGNED NOT NULL,
  is_reserve TINYINT(1)        NOT NULL DEFAULT 0,
  created_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (season_id, driver_id),
  KEY ix_dst_team (team_id, season_id),
  KEY ix_dst_driver (driver_id),
  CONSTRAINT fk_dst_season FOREIGN KEY (season_id) REFERENCES seasons (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_dst_driver FOREIGN KEY (driver_id) REFERENCES drivers (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_dst_team FOREIGN KEY (team_id) REFERENCES teams (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- location is generated from city + country, so the display string the
-- frontend uses ("Melbourne, Australia") cannot disagree with its parts.
CREATE TABLE circuits (
  id           SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name         VARCHAR(80)       NOT NULL,
  city         VARCHAR(60)       NOT NULL,
  country      VARCHAR(60)       NOT NULL,
  location     VARCHAR(121)      GENERATED ALWAYS AS (CONCAT(city, ', ', country)) STORED,
  circuit_type ENUM('Permanent racing circuit','Street circuit',
                    'Street and park circuit','Street and permanent circuit') NOT NULL,
  length_km    DECIMAL(5,3)      NULL,
  laps         SMALLINT UNSIGNED NULL,
  image_url    VARCHAR(255)      NULL,   -- Cloudinary (or /uploads) address, added by 05_task4_upgrade.sql
  created_at   DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_circuits_name (name),
  KEY ix_circuits_country (country),
  KEY ix_circuits_type (circuit_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A race belongs to one season and one circuit. Round numbers restart every
-- season, so the natural key is (season_id, round). The location shown on the
-- race pages comes from the circuit, not from a copy on this table.
CREATE TABLE races (
  id         SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  season_id  SMALLINT UNSIGNED NOT NULL,
  circuit_id SMALLINT UNSIGNED NOT NULL,
  round      TINYINT UNSIGNED  NOT NULL,
  name       VARCHAR(80)       NOT NULL,
  race_date  DATE              NOT NULL,
  start_time TIME              NULL,
  is_sprint  TINYINT(1)        NOT NULL DEFAULT 0,   -- sprint weekend
  image_url  VARCHAR(255)      NULL,                 -- Cloudinary (or /uploads) address, added by 05_task4_upgrade.sql
  created_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_races_season_round (season_id, round),
  KEY ix_races_circuit (circuit_id),
  KEY ix_races_date (race_date),
  KEY ix_races_name (name),
  CONSTRAINT fk_races_season FOREIGN KEY (season_id) REFERENCES seasons (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_races_circuit FOREIGN KEY (circuit_id) REFERENCES circuits (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_races_round CHECK (round BETWEEN 1 AND 60)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ---------------------------------------------------------------------
-- 3. RESULTS AND STANDINGS
-- ---------------------------------------------------------------------

-- Associative entity: many-to-many between drivers and races, with the
-- attributes of that participation (grid, finish, points, status).
CREATE TABLE race_results (
  id              BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  race_id         SMALLINT UNSIGNED NOT NULL,
  driver_id       SMALLINT UNSIGNED NOT NULL,
  team_id         SMALLINT UNSIGNED NOT NULL,   -- constructor entered for this race
  grid_position   TINYINT UNSIGNED  NULL,       -- NULL = pit lane start
  finish_position TINYINT UNSIGNED  NULL,       -- NULL = not classified
  points          DECIMAL(4,1)      NOT NULL DEFAULT 0.0,
  status          ENUM('finished','lapped','dnf','dns','dsq') NOT NULL DEFAULT 'finished',
  fastest_lap     TINYINT(1)        NOT NULL DEFAULT 0,
  created_at      DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_results_race_driver (race_id, driver_id),
  KEY ix_results_driver (driver_id),
  KEY ix_results_team (team_id),
  KEY ix_results_race_position (race_id, finish_position),
  CONSTRAINT fk_results_race FOREIGN KEY (race_id) REFERENCES races (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_results_driver FOREIGN KEY (driver_id) REFERENCES drivers (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_results_team FOREIGN KEY (team_id) REFERENCES teams (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_results_points CHECK (points >= 0 AND points <= 50),
  CONSTRAINT ck_results_finish CHECK (finish_position IS NULL OR finish_position BETWEEN 1 AND 99),
  CONSTRAINT ck_results_grid CHECK (grid_position IS NULL OR grid_position BETWEEN 0 AND 99)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Season aggregate per driver. Composite primary key (season_id, driver_id):
-- one row per driver per season, and it is the natural key.
CREATE TABLE driver_standings (
  season_id  SMALLINT UNSIGNED NOT NULL,
  driver_id  SMALLINT UNSIGNED NOT NULL,
  team_id    SMALLINT UNSIGNED NULL,
  points     DECIMAL(6,1)      NOT NULL DEFAULT 0.0,
  wins       TINYINT UNSIGNED  NOT NULL DEFAULT 0,
  podiums    TINYINT UNSIGNED  NOT NULL DEFAULT 0,
  updated_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (season_id, driver_id),
  KEY ix_ds_points (season_id, points),
  KEY ix_ds_driver (driver_id),
  KEY ix_ds_team (team_id),
  CONSTRAINT fk_ds_season FOREIGN KEY (season_id) REFERENCES seasons (id) ON DELETE CASCADE,
  CONSTRAINT fk_ds_driver FOREIGN KEY (driver_id) REFERENCES drivers (id) ON DELETE CASCADE,
  CONSTRAINT fk_ds_team FOREIGN KEY (team_id) REFERENCES teams (id) ON DELETE SET NULL,
  CONSTRAINT ck_ds_points CHECK (points >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE team_standings (
  season_id  SMALLINT UNSIGNED NOT NULL,
  team_id    SMALLINT UNSIGNED NOT NULL,
  points     DECIMAL(6,1)      NOT NULL DEFAULT 0.0,
  wins       TINYINT UNSIGNED  NOT NULL DEFAULT 0,
  podiums    TINYINT UNSIGNED  NOT NULL DEFAULT 0,
  updated_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (season_id, team_id),
  KEY ix_ts_points (season_id, points),
  KEY ix_ts_team (team_id),
  CONSTRAINT fk_ts_season FOREIGN KEY (season_id) REFERENCES seasons (id) ON DELETE CASCADE,
  CONSTRAINT fk_ts_team FOREIGN KEY (team_id) REFERENCES teams (id) ON DELETE CASCADE,
  CONSTRAINT ck_ts_points CHECK (points >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ---------------------------------------------------------------------
-- 4. SOCIAL FEATURES
-- ---------------------------------------------------------------------

CREATE TABLE news (
  id           BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  author_id    BIGINT UNSIGNED  NOT NULL,
  title        VARCHAR(140)     NOT NULL,
  slug         VARCHAR(160)     NOT NULL,
  body         TEXT             NOT NULL,
  image_url    VARCHAR(255)     NULL,
  is_published TINYINT(1)       NOT NULL DEFAULT 1,
  published_at DATETIME         NULL,
  created_at   DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_news_slug (slug),
  KEY ix_news_author (author_id),
  KEY ix_news_feed (is_published, published_at),
  FULLTEXT KEY ft_news_text (title, body),
  CONSTRAINT fk_news_author FOREIGN KEY (author_id) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One discussion table for every content page. A comment has exactly one
-- parent, enforced by ck_comments_one_parent, and each parent column keeps a
-- real foreign key, so a comment can never point at a row that does not exist.
CREATE TABLE comments (
  id         BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  user_id    BIGINT UNSIGNED   NOT NULL,
  body       VARCHAR(1000)     NOT NULL,
  driver_id  SMALLINT UNSIGNED NULL,
  team_id    SMALLINT UNSIGNED NULL,
  race_id    SMALLINT UNSIGNED NULL,
  circuit_id SMALLINT UNSIGNED NULL,
  news_id    BIGINT UNSIGNED   NULL,
  created_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_comments_user (user_id, created_at),
  KEY ix_comments_driver (driver_id, created_at),
  KEY ix_comments_team (team_id, created_at),
  KEY ix_comments_race (race_id, created_at),
  KEY ix_comments_circuit (circuit_id, created_at),
  KEY ix_comments_news (news_id, created_at),
  CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_driver FOREIGN KEY (driver_id) REFERENCES drivers (id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_team FOREIGN KEY (team_id) REFERENCES teams (id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_race FOREIGN KEY (race_id) REFERENCES races (id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_circuit FOREIGN KEY (circuit_id) REFERENCES circuits (id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_news FOREIGN KEY (news_id) REFERENCES news (id) ON DELETE CASCADE,
  CONSTRAINT ck_comments_one_parent CHECK (
    (driver_id  IS NOT NULL) + (team_id  IS NOT NULL) + (race_id    IS NOT NULL)
  + (circuit_id IS NOT NULL) + (news_id  IS NOT NULL) = 1),
  CONSTRAINT ck_comments_body CHECK (CHAR_LENGTH(body) BETWEEN 2 AND 1000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Pure many-to-many junction: a user likes a news post at most once, and the
-- pair (user_id, news_id) is the primary key.
CREATE TABLE likes (
  user_id    BIGINT UNSIGNED NOT NULL,
  news_id    BIGINT UNSIGNED NOT NULL,
  created_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, news_id),
  KEY ix_likes_news (news_id),
  CONSTRAINT fk_likes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_likes_news FOREIGN KEY (news_id) REFERENCES news (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Favourites: a user saves a driver or a team (exactly one of the two).
CREATE TABLE favorites (
  id         BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  user_id    BIGINT UNSIGNED   NOT NULL,
  driver_id  SMALLINT UNSIGNED NULL,
  team_id    SMALLINT UNSIGNED NULL,
  created_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_fav_user_driver (user_id, driver_id),
  UNIQUE KEY uq_fav_user_team (user_id, team_id),
  KEY ix_fav_driver (driver_id),
  KEY ix_fav_team (team_id),
  CONSTRAINT fk_fav_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_fav_driver FOREIGN KEY (driver_id) REFERENCES drivers (id) ON DELETE CASCADE,
  CONSTRAINT fk_fav_team FOREIGN KEY (team_id) REFERENCES teams (id) ON DELETE CASCADE,
  CONSTRAINT ck_favorites_one_target CHECK ((driver_id IS NULL) <> (team_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Audit trail behind the "Recent Activities" panel of the dashboard.
CREATE TABLE activity_log (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NULL,          -- NULL = written by a trigger / system
  action      ENUM('created','updated','deleted') NOT NULL,
  entity_type ENUM('driver','team','race','circuit','news','comment','user') NOT NULL,
  entity_id   BIGINT UNSIGNED NOT NULL,
  description VARCHAR(255)    NOT NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_activity_recent (created_at),
  KEY ix_activity_entity (entity_type, entity_id),
  KEY ix_activity_user (user_id),
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ---------------------------------------------------------------------
-- 5. READ VIEWS (standings with position, race status, news counters)
-- ---------------------------------------------------------------------

-- Championship position is derived, never stored: RANK() over the points.
CREATE VIEW v_driver_standings AS
SELECT ds.season_id,
       s.year,
       ds.driver_id,
       d.full_name   AS driver_name,
       d.driver_number,
       ds.team_id,
       t.name        AS team_name,
       ds.points,
       ds.wins,
       ds.podiums,
       RANK() OVER (PARTITION BY ds.season_id ORDER BY ds.points DESC, ds.wins DESC) AS position
FROM driver_standings ds
JOIN seasons s ON s.id = ds.season_id
JOIN drivers d ON d.id = ds.driver_id
LEFT JOIN teams t ON t.id = ds.team_id;

CREATE VIEW v_team_standings AS
SELECT ts.season_id,
       s.year,
       ts.team_id,
       t.name AS team_name,
       t.country,
       ts.points,
       ts.wins,
       ts.podiums,
       RANK() OVER (PARTITION BY ts.season_id ORDER BY ts.points DESC, ts.wins DESC) AS position
FROM team_standings ts
JOIN seasons s ON s.id = ts.season_id
JOIN teams t ON t.id = ts.team_id;

-- Race list with the circuit data and the Completed / Upcoming status that the
-- Angular pages compute today with raceStatus(date).
CREATE VIEW v_races AS
SELECT r.id,
       r.season_id,
       r.round,
       r.name,
       r.race_date,
       r.start_time,
       r.is_sprint,
       c.id       AS circuit_id,
       c.name     AS circuit_name,
       c.location,
       c.country,
       c.circuit_type,
       CASE WHEN r.race_date < CURDATE() THEN 'Completed' ELSE 'Upcoming' END AS status
FROM races r
JOIN circuits c ON c.id = r.circuit_id;

CREATE VIEW v_race_results AS
SELECT rr.id,
       rr.race_id,
       r.round,
       r.name  AS race_name,
       r.race_date,
       rr.driver_id,
       d.full_name AS driver_name,
       d.driver_number,
       rr.team_id,
       t.name  AS team_name,
       rr.grid_position,
       rr.finish_position,
       rr.points,
       rr.status,
       rr.fastest_lap
FROM race_results rr
JOIN races r   ON r.id = rr.race_id
JOIN drivers d ON d.id = rr.driver_id
JOIN teams t   ON t.id = rr.team_id;

-- News feed with the author name and the two counters the UI shows.
CREATE VIEW v_news_feed AS
SELECT n.id,
       n.title,
       n.slug,
       n.body,
       n.image_url,
       n.is_published,
       n.published_at,
       n.created_at,
       n.updated_at,
       n.author_id,
       u.name AS author_name,
       (SELECT COUNT(*) FROM likes    l WHERE l.news_id = n.id) AS like_count,
       (SELECT COUNT(*) FROM comments c WHERE c.news_id = n.id) AS comment_count
FROM news n
JOIN users u ON u.id = n.author_id;
