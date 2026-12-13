-- =====================================================================
-- Pole Position: Task 4 upgrade (non-destructive)
-- =====================================================================
-- For an installation that already has data (XAMPP MariaDB, port 3307).
-- It only ADDS things:
--   1. circuits.image_url   (nullable) - picture of the circuit
--   2. races.image_url      (nullable) - picture of the Grand Prix
--   3. race_reminder_log    (new table) - remembers who already got the
--                                          reminder email for a race
-- Nothing is deleted, no column is changed and no row is rewritten.
-- Safe to run more than once: every step checks first.
--
-- How to run it:
--   phpMyAdmin: choose the pole_position database on the left, then Import,
--               choose this file, press Go.
--   or command line:
--   mysql -u root -P 3307 pole_position < backend/sql/05_task4_upgrade.sql
-- The database must already exist. If yours is not called pole_position,
-- change the USE line below (it is the same as in 04_app_features.sql).
-- =====================================================================

USE pole_position;

-- 1 + 2. Add a column only when it is not there yet.
DROP PROCEDURE IF EXISTS pp_add_column;

DELIMITER $$

CREATE PROCEDURE pp_add_column(IN tbl VARCHAR(64), IN col VARCHAR(64), IN definition VARCHAR(255))
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col) THEN
    SET @pp_sql = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` ', definition);
    PREPARE pp_stmt FROM @pp_sql;
    EXECUTE pp_stmt;
    DEALLOCATE PREPARE pp_stmt;
  END IF;
END$$

DELIMITER ;

CALL pp_add_column('circuits', 'image_url', 'VARCHAR(255) NULL AFTER `laps`');
CALL pp_add_column('races',    'image_url', 'VARCHAR(255) NULL AFTER `is_sprint`');

DROP PROCEDURE IF EXISTS pp_add_column;

-- 3. One row per race and user who already received the reminder email.
CREATE TABLE IF NOT EXISTS race_reminder_log (
  race_id SMALLINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED   NOT NULL,
  sent_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (race_id, user_id),
  KEY ix_reminder_user (user_id),
  CONSTRAINT fk_reminder_race FOREIGN KEY (race_id) REFERENCES races (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_reminder_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Check the result: three rows, one per change.
SELECT 'circuits.image_url' AS added,
       (SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'circuits' AND COLUMN_NAME = 'image_url') AS present
UNION ALL
SELECT 'races.image_url',
       (SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'races' AND COLUMN_NAME = 'image_url')
UNION ALL
SELECT 'race_reminder_log',
       (SELECT COUNT(*) FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'race_reminder_log');
