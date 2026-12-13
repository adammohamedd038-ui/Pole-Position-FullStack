-- =====================================================================
--  Pole Position - Formula 1 web project
--  Migration 002: seed data
--
--  Source of the catalogue rows: src/app/core/data/seed.ts of the Angular
--  frontend (2026 season, championship points after the Qatar GP). The ids
--  are kept identical to the frontend ids, so a link such as /drivers/4
--  keeps working once the API replaces localStorage.
--
--  Sections 6 and 7 are illustrative sample rows: seed.ts has no race
--  results, news, comments, likes or favourites. They exist so that every
--  table and every relationship has data to demonstrate.
--
--  Run after 01_schema.sql:   mysql -u root -p < 02_seed.sql
-- =====================================================================

SET NAMES utf8mb4;
USE pole_position;

-- 1. Roles -------------------------------------------------------------
INSERT INTO roles (id, name, description) VALUES
  (1, 'super_admin', 'Super Admin: full access, delete records, post news, manage accounts'),
  (2, 'staff', 'Staff: dashboard, create and edit records, post news'),
  (3, 'user',  'User: browse, comment, like and save favourites');

-- 2. Demo content authors (disabled; no reusable demo passwords)
INSERT INTO users (id, role_id, name, email, password_hash, is_active) VALUES
  (1, 1, 'Demo Admin', 'admin@pole.test', '!', 0),
  (2, 2, 'Demo Staff', 'staff@pole.test', '!', 0),
  (3, 3, 'Demo User',  'user@pole.test',  '!', 0);

-- 3. Season ------------------------------------------------------------
INSERT INTO seasons (id, year, name, is_current) VALUES
  (1, 2026, '2026 Formula 1 World Championship', 1),
  (2, 2027, '2027 Formula 1 World Championship', 0);   -- upcoming, no results yet

-- 4. Teams (seed.ts TEAMS) ---------------------------------------------
INSERT INTO teams (id, name, short_name, country) VALUES
  (1, 'Mercedes', 'MER', 'United Kingdom'),
  (2, 'Ferrari', 'FER', 'Italy'),
  (3, 'Red Bull Racing', 'RBR', 'Austria'),
  (4, 'McLaren', 'MCL', 'United Kingdom'),
  (5, 'Racing Bulls', 'RB', 'Italy'),
  (6, 'Alpine', 'ALP', 'France'),
  (7, 'Haas', 'HAS', 'United States'),
  (8, 'Audi', 'AUD', 'Switzerland'),
  (9, 'Williams', 'WIL', 'United Kingdom'),
  (10, 'Aston Martin', 'AMR', 'United Kingdom'),
  (11, 'Cadillac', 'CAD', 'United States');

-- 5. Drivers (seed.ts DRIVERS) ----------------------------------------
INSERT INTO drivers (id, first_name, last_name, driver_number, country) VALUES
  (1, 'Kimi', 'Antonelli', 12, 'Italy'),
  (2, 'Max', 'Verstappen', 3, 'Netherlands'),
  (3, 'George', 'Russell', 63, 'United Kingdom'),
  (4, 'Lewis', 'Hamilton', 44, 'United Kingdom'),
  (5, 'Lando', 'Norris', 1, 'United Kingdom'),
  (6, 'Charles', 'Leclerc', 16, 'Monaco'),
  (7, 'Oscar', 'Piastri', 81, 'Australia'),
  (8, 'Isack', 'Hadjar', 6, 'France'),
  (9, 'Liam', 'Lawson', 30, 'New Zealand'),
  (10, 'Pierre', 'Gasly', 10, 'France'),
  (11, 'Arvid', 'Lindblad', 41, 'United Kingdom'),
  (12, 'Franco', 'Colapinto', 43, 'Argentina'),
  (13, 'Oliver', 'Bearman', 87, 'United Kingdom'),
  (14, 'Gabriel', 'Bortoleto', 5, 'Brazil'),
  (15, 'Nico', 'Hulkenberg', 27, 'Germany'),
  (16, 'Carlos', 'Sainz', 55, 'Spain'),
  (17, 'Esteban', 'Ocon', 31, 'France'),
  (18, 'Fernando', 'Alonso', 14, 'Spain'),
  (19, 'Alexander', 'Albon', 23, 'Thailand'),
  (20, 'Lance', 'Stroll', 18, 'Canada'),
  (21, 'Valtteri', 'Bottas', 77, 'Finland'),
  (22, 'Sergio', 'Perez', 11, 'Mexico');

-- 6. Circuits (seed.ts CIRCUITS) --------------------------------------
INSERT INTO circuits (id, name, city, country, circuit_type) VALUES
  (1, 'Albert Park Grand Prix Circuit', 'Melbourne', 'Australia', 'Street and park circuit'),
  (2, 'Shanghai International Circuit', 'Shanghai', 'China', 'Permanent racing circuit'),
  (3, 'Suzuka International Racing Course', 'Suzuka', 'Japan', 'Permanent racing circuit'),
  (4, 'Miami International Autodrome', 'Miami', 'United States', 'Street circuit'),
  (5, 'Circuit Gilles-Villeneuve', 'Montreal', 'Canada', 'Street circuit'),
  (6, 'Circuit de Monaco', 'Monte Carlo', 'Monaco', 'Street circuit'),
  (7, 'Circuit de Barcelona-Catalunya', 'Barcelona', 'Spain', 'Permanent racing circuit'),
  (8, 'Red Bull Ring', 'Spielberg', 'Austria', 'Permanent racing circuit'),
  (9, 'Silverstone Circuit', 'Silverstone', 'United Kingdom', 'Permanent racing circuit'),
  (10, 'Circuit de Spa-Francorchamps', 'Spa', 'Belgium', 'Permanent racing circuit'),
  (11, 'Hungaroring', 'Budapest', 'Hungary', 'Permanent racing circuit'),
  (12, 'Circuit Zandvoort', 'Zandvoort', 'Netherlands', 'Permanent racing circuit'),
  (13, 'Monza Circuit', 'Monza', 'Italy', 'Permanent racing circuit'),
  (14, 'Madring', 'Madrid', 'Spain', 'Street and permanent circuit'),
  (15, 'Baku City Circuit', 'Baku', 'Azerbaijan', 'Street circuit'),
  (16, 'Sepang International Circuit', 'Kuala Lumpur', 'Malaysia', 'Permanent racing circuit'),
  (17, 'Marina Bay Street Circuit', 'Singapore', 'Singapore', 'Street circuit'),
  (18, 'Circuit of The Americas', 'Austin', 'United States', 'Permanent racing circuit'),
  (19, 'Autodromo Hermanos Rodriguez', 'Mexico City', 'Mexico', 'Permanent racing circuit'),
  (20, 'Interlagos Circuit', 'Sao Paulo', 'Brazil', 'Permanent racing circuit'),
  (21, 'Las Vegas Strip Circuit', 'Las Vegas', 'United States', 'Street circuit'),
  (22, 'Lusail International Circuit', 'Lusail', 'Qatar', 'Permanent racing circuit'),
  (23, 'Yas Marina Circuit', 'Abu Dhabi', 'United Arab Emirates', 'Permanent racing circuit'),
  (24, 'Bahrain International Circuit', 'Sakhir', 'Bahrain', 'Permanent racing circuit'),
  (25, 'Jeddah Corniche Circuit', 'Jeddah', 'Saudi Arabia', 'Street circuit'),
  (26, 'Autodromo Internacional do Algarve', 'Portimao', 'Portugal', 'Permanent racing circuit'),
  (27, 'Istanbul Park', 'Istanbul', 'Turkiye', 'Permanent racing circuit');
--    Ids 25-27 exist for the 2027 calendar only (Jeddah, Portimao, Istanbul);
--    the 2026 calendar of seed.ts does not use them.

-- 7. Races (seed.ts RACES) --------------------------------------------
INSERT INTO races (id, season_id, circuit_id, round, name, race_date) VALUES
  (1, 1, 1, 1, 'Australian Grand Prix', '2026-03-08'),
  (2, 1, 2, 2, 'Chinese Grand Prix', '2026-03-15'),
  (3, 1, 3, 3, 'Japanese Grand Prix', '2026-03-29'),
  (4, 1, 4, 4, 'Miami Grand Prix', '2026-05-03'),
  (5, 1, 5, 5, 'Canadian Grand Prix', '2026-05-24'),
  (6, 1, 6, 6, 'Monaco Grand Prix', '2026-06-07'),
  (7, 1, 7, 7, 'Barcelona Grand Prix', '2026-06-14'),
  (8, 1, 8, 8, 'Austrian Grand Prix', '2026-06-28'),
  (9, 1, 9, 9, 'British Grand Prix', '2026-07-05'),
  (10, 1, 10, 10, 'Belgian Grand Prix', '2026-07-19'),
  (11, 1, 11, 11, 'Hungarian Grand Prix', '2026-07-26'),
  (12, 1, 12, 12, 'Dutch Grand Prix', '2026-08-23'),
  (13, 1, 13, 13, 'Italian Grand Prix', '2026-09-06'),
  (14, 1, 14, 14, 'Spanish Grand Prix', '2026-09-13'),
  (15, 1, 15, 15, 'Azerbaijan Grand Prix', '2026-09-26'),
  (16, 1, 16, 16, 'Bahrain Grand Prix', '2026-10-04'),
  (17, 1, 17, 17, 'Singapore Grand Prix', '2026-10-11'),
  (18, 1, 18, 18, 'United States Grand Prix', '2026-10-25'),
  (19, 1, 19, 19, 'Mexico City Grand Prix', '2026-11-01'),
  (20, 1, 20, 20, 'Sao Paulo Grand Prix', '2026-11-08'),
  (21, 1, 21, 21, 'Las Vegas Grand Prix', '2026-11-21'),
  (22, 1, 22, 22, 'Qatar Grand Prix', '2026-11-29'),
  (23, 1, 23, 23, 'Abu Dhabi Grand Prix', '2026-12-06');

-- 7b. Season line-ups (driver_season_team) -----------------------------
--     2026 is the grid of seed.ts. 2027 repeats the same 22 drivers with
--     the same teams: seed.ts carries no transfers, so the 2027 grid is
--     stated as unchanged rather than invented. A transfer is a new row
--     for that season, never an edit that rewrites the past.
INSERT INTO driver_season_team (season_id, driver_id, team_id) VALUES
  (1, 1, 1),
  (1, 2, 3),
  (1, 3, 1),
  (1, 4, 2),
  (1, 5, 4),
  (1, 6, 2),
  (1, 7, 4),
  (1, 8, 3),
  (1, 9, 5),
  (1, 10, 6),
  (1, 11, 5),
  (1, 12, 6),
  (1, 13, 7),
  (1, 14, 8),
  (1, 15, 8),
  (1, 16, 9),
  (1, 17, 7),
  (1, 18, 10),
  (1, 19, 9),
  (1, 20, 10),
  (1, 21, 11),
  (1, 22, 11);

INSERT INTO driver_season_team (season_id, driver_id, team_id) VALUES
  (2, 1, 1),
  (2, 2, 3),
  (2, 3, 1),
  (2, 4, 2),
  (2, 5, 4),
  (2, 6, 2),
  (2, 7, 4),
  (2, 8, 3),
  (2, 9, 5),
  (2, 10, 6),
  (2, 11, 5),
  (2, 12, 6),
  (2, 13, 7),
  (2, 14, 8),
  (2, 15, 8),
  (2, 16, 9),
  (2, 17, 7),
  (2, 18, 10),
  (2, 19, 9),
  (2, 20, 10),
  (2, 21, 11),
  (2, 22, 11);

-- 8. Championship standings after the Qatar GP (seed.ts points) --------
--    Position is not stored: v_driver_standings / v_team_standings derive
--    it with RANK() from these points.
INSERT INTO driver_standings (season_id, driver_id, team_id, points) VALUES
  (1, 1, 1, 427),
  (1, 2, 3, 316),
  (1, 3, 1, 282),
  (1, 4, 2, 275),
  (1, 5, 4, 274),
  (1, 6, 2, 256),
  (1, 7, 4, 182),
  (1, 8, 3, 126),
  (1, 9, 5, 91),
  (1, 10, 6, 52),
  (1, 11, 5, 38),
  (1, 12, 6, 35),
  (1, 13, 7, 23),
  (1, 14, 8, 15),
  (1, 15, 8, 14),
  (1, 16, 9, 11),
  (1, 17, 7, 7),
  (1, 18, 10, 7),
  (1, 19, 9, 5),
  (1, 20, 10, 0),
  (1, 21, 11, 0),
  (1, 22, 11, 0);

INSERT INTO team_standings (season_id, team_id, points) VALUES
  (1, 1, 709),
  (1, 2, 531),
  (1, 3, 456),
  (1, 4, 456),
  (1, 5, 116),
  (1, 6, 87),
  (1, 7, 31),
  (1, 8, 29),
  (1, 9, 16),
  (1, 10, 7),
  (1, 11, 0);

-- 9. SAMPLE race results: Qatar GP, round 22 ---------------------------
--    Illustrative rows only (seed.ts has no results). Points follow the
--    F1 system: 25-18-15-12-10-8-6-4-2-1, plus 1 for the fastest lap.
INSERT INTO race_results (race_id, driver_id, team_id, grid_position, finish_position, points, status, fastest_lap) VALUES
  (22, 1, 1, 1, 1, 25, 'finished', 0),
  (22, 2, 3, 2, 2, 18, 'finished', 0),
  (22, 3, 1, 3, 3, 15, 'finished', 0),
  (22, 4, 2, 4, 4, 12, 'finished', 0),
  (22, 5, 4, 5, 5, 11, 'finished', 1),
  (22, 6, 2, 6, 6, 8, 'finished', 0),
  (22, 7, 4, 7, 7, 6, 'finished', 0),
  (22, 8, 3, 8, 8, 4, 'finished', 0),
  (22, 9, 5, 9, 9, 2, 'finished', 0),
  (22, 10, 6, 10, 10, 1, 'finished', 0);

-- 10. SAMPLE news posts (staff author, no image files in the repository) --
INSERT INTO news (id, author_id, title, slug, body, image_url, is_published, published_at) VALUES
  (1, 2, 'Qatar Grand Prix: the title fight tightens', 'qatar-grand-prix-title-fight',
      'The Qatar Grand Prix delivered another swing in the championship. The gap at the top is now the smallest it has been since the opening rounds.',
      NULL, 1, '2026-11-29 21:30:00'),
  (2, 2, 'Cadillac completes its first full season', 'cadillac-first-full-season',
      'The newest team on the grid finished its first full season with both cars on the lead lap more often than any other midfield entry in the second half of the year.',
      NULL, 1, '2026-12-02 18:00:00'),
  (3, 2, 'Abu Dhabi closes the 2026 season', 'abu-dhabi-closes-2026-season',
      'Yas Marina hosted the final round of the championship. Full classification and the final standings are available on the races page.',
      NULL, 1, '2026-12-06 20:15:00');

-- 11. SAMPLE discussion (comments on a driver, a team, a race and a post) --
INSERT INTO comments (user_id, body, driver_id, team_id, race_id, news_id) VALUES
  (3, 'What a season from him, the consistency in the second half was unreal.', 1, NULL, NULL, NULL),
  (3, 'The pit stops have been the difference all year.', NULL, 2, NULL, NULL),
  (1, 'That last stint on the hard tyre was the race.', NULL, NULL, 22, NULL),
  (3, 'Good summary, thanks for writing these up.', NULL, NULL, NULL, 1),
  (1, 'Their first season went better than most people expected.', NULL, NULL, NULL, 2);

-- 12. SAMPLE likes and favourites --------------------------------------
INSERT INTO likes (user_id, news_id) VALUES (3, 1), (3, 3), (1, 1), (1, 2), (2, 3);

INSERT INTO favorites (user_id, driver_id, team_id) VALUES
  (3, 1, NULL), (3, NULL, 2), (1, 2, NULL), (1, NULL, 1);

-- 12b. 2027 calendar: 24 rounds, 10 sprint weekends ---------------------
--      The real published calendar, announced 16 September 2026:
--      corp.formula1.com/2027-calendar-announced-with-10-sprint-events
--      race_date is the last day of the weekend: Sunday, except Las Vegas,
--      which ends on Saturday. No results and no standings
--      rows: the season has not started.
INSERT INTO races (id, season_id, circuit_id, round, name, race_date, is_sprint) VALUES
  (101, 2, 24, 1, 'Bahrain Grand Prix', '2027-03-14', 1),
  (102, 2, 25, 2, 'Saudi Arabian Grand Prix', '2027-03-21', 0),
  (103, 2, 1, 3, 'Australian Grand Prix', '2027-04-04', 1),
  (104, 2, 3, 4, 'Japanese Grand Prix', '2027-04-11', 1),
  (105, 2, 2, 5, 'Chinese Grand Prix', '2027-04-18', 0),
  (106, 2, 4, 6, 'Miami Grand Prix', '2027-05-02', 0),
  (107, 2, 5, 7, 'Canadian Grand Prix', '2027-05-23', 1),
  (108, 2, 6, 8, 'Monaco Grand Prix', '2027-06-06', 1),
  (109, 2, 26, 9, 'Portuguese Grand Prix', '2027-06-20', 0),
  (110, 2, 9, 10, 'British Grand Prix', '2027-07-04', 1),
  (111, 2, 8, 11, 'Austrian Grand Prix', '2027-07-11', 0),
  (112, 2, 10, 12, 'Belgian Grand Prix', '2027-07-25', 0),
  (113, 2, 11, 13, 'Hungarian Grand Prix', '2027-08-01', 0),
  (114, 2, 13, 14, 'Italian Grand Prix', '2027-09-05', 1),
  (115, 2, 14, 15, 'Spanish Grand Prix', '2027-09-12', 0),
  (116, 2, 15, 16, 'Azerbaijan Grand Prix', '2027-09-26', 0),
  (117, 2, 27, 17, 'Turkish Grand Prix', '2027-10-03', 0),
  (118, 2, 17, 18, 'Singapore Grand Prix', '2027-10-10', 0),
  (119, 2, 18, 19, 'United States Grand Prix', '2027-10-24', 0),
  (120, 2, 19, 20, 'Mexico City Grand Prix', '2027-10-31', 0),
  (121, 2, 20, 21, 'Sao Paulo Grand Prix', '2027-11-07', 1),
  (122, 2, 21, 22, 'Las Vegas Grand Prix', '2027-11-20', 0),
  (123, 2, 22, 23, 'Qatar Grand Prix', '2027-12-05', 1),
  (124, 2, 23, 24, 'Abu Dhabi Grand Prix', '2027-12-12', 1);

-- 13. Counters ---------------------------------------------------------
--     AUTO_INCREMENT continues after the explicit ids above.
