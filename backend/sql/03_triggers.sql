-- =====================================================================
--  Pole Position - Formula 1 web project
--  Migration 003: activity log triggers
--
--  The admin dashboard shows a "Recent Activities" panel fed by
--  activity_log. Writing those rows from a trigger means the log stays
--  correct even when a row is changed by hand in MySQL, not only through
--  the API.
--
--  Who did it: the API runs
--      SET @actor_user_id = <id of the logged-in user>;
--  on its connection before an INSERT / UPDATE / DELETE. When the variable
--  is not set the row is logged with user_id = NULL ("system").
--
--  Created after 02_seed.sql on purpose: the initial data load must not
--  fill the panel with 60 fake "Added ..." entries.
-- =====================================================================

SET NAMES utf8mb4;
USE pole_position;

DROP TRIGGER IF EXISTS trg_drivers_after_insert;
DROP TRIGGER IF EXISTS trg_drivers_after_update;
DROP TRIGGER IF EXISTS trg_drivers_after_delete;
DROP TRIGGER IF EXISTS trg_teams_after_insert;
DROP TRIGGER IF EXISTS trg_teams_after_update;
DROP TRIGGER IF EXISTS trg_teams_after_delete;
DROP TRIGGER IF EXISTS trg_races_after_insert;
DROP TRIGGER IF EXISTS trg_races_after_update;
DROP TRIGGER IF EXISTS trg_races_after_delete;
DROP TRIGGER IF EXISTS trg_circuits_after_insert;
DROP TRIGGER IF EXISTS trg_circuits_after_update;
DROP TRIGGER IF EXISTS trg_circuits_after_delete;

-- Drivers ---------------------------------------------------------------
CREATE TRIGGER trg_drivers_after_insert AFTER INSERT ON drivers FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'created', 'driver', NEW.id, CONCAT('Added driver ', NEW.full_name));

CREATE TRIGGER trg_drivers_after_update AFTER UPDATE ON drivers FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'updated', 'driver', NEW.id, CONCAT('Updated driver ', NEW.full_name));

CREATE TRIGGER trg_drivers_after_delete AFTER DELETE ON drivers FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'deleted', 'driver', OLD.id, CONCAT('Deleted driver ', OLD.full_name));

-- Teams -----------------------------------------------------------------
CREATE TRIGGER trg_teams_after_insert AFTER INSERT ON teams FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'created', 'team', NEW.id, CONCAT('Added team ', NEW.name));

CREATE TRIGGER trg_teams_after_update AFTER UPDATE ON teams FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'updated', 'team', NEW.id, CONCAT('Updated team ', NEW.name));

CREATE TRIGGER trg_teams_after_delete AFTER DELETE ON teams FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'deleted', 'team', OLD.id, CONCAT('Deleted team ', OLD.name));

-- Races -----------------------------------------------------------------
CREATE TRIGGER trg_races_after_insert AFTER INSERT ON races FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'created', 'race', NEW.id, CONCAT('Added race ', NEW.name));

CREATE TRIGGER trg_races_after_update AFTER UPDATE ON races FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'updated', 'race', NEW.id, CONCAT('Updated race ', NEW.name));

CREATE TRIGGER trg_races_after_delete AFTER DELETE ON races FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'deleted', 'race', OLD.id, CONCAT('Deleted race ', OLD.name));

-- Circuits --------------------------------------------------------------
CREATE TRIGGER trg_circuits_after_insert AFTER INSERT ON circuits FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'created', 'circuit', NEW.id, CONCAT('Added circuit ', NEW.name));

CREATE TRIGGER trg_circuits_after_update AFTER UPDATE ON circuits FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'updated', 'circuit', NEW.id, CONCAT('Updated circuit ', NEW.name));

CREATE TRIGGER trg_circuits_after_delete AFTER DELETE ON circuits FOR EACH ROW
  INSERT INTO activity_log (user_id, action, entity_type, entity_id, description)
  VALUES (@actor_user_id, 'deleted', 'circuit', OLD.id, CONCAT('Deleted circuit ', OLD.name));
