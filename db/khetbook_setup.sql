-- ============================================================
--   KhetBook — Complete Database Setup (ONE FILE)
--   Creates the database + every table the project needs:
--   original tables (users, farms, crops, expenses, incomes,
--   market_prices, contact_messages) AND the 5 new feature tables
--   (crop_reference, inventory, labour, weather_log),
--   plus the crop_reference seed data.
--
--   Import this single file — nothing else to run for setup.
--     mysql -u root -p < db/khetbook_setup.sql
--   (or phpMyAdmin -> Import -> choose this file -> Go)
--
--   Safe to re-run: every CREATE TABLE uses IF NOT EXISTS, and every
--   ALTER TABLE is written to work on MySQL 5.6+ / MariaDB 10.0+ (see
--   the kb_add_col_if_missing() helper below) rather than relying on
--   "ADD COLUMN IF NOT EXISTS", which only some newer server versions
--   understand and which throws a syntax error on older ones — that
--   mismatch is a common cause of "error when importing on another
--   computer" when the two machines run different MySQL/MariaDB builds.
--
--   NOTE — this file only creates the SCHEMA (empty tables) plus a
--   little starter/reference data. It does NOT contain your farms,
--   crops, expenses etc. Re-running it on a new computer will never
--   bring your existing data with it — for that, see
--   db/MOVING-TO-ANOTHER-COMPUTER.md, which explains how to export a
--   full data dump from the machine that has your data and import it
--   on the new one.
-- ============================================================

CREATE DATABASE IF NOT EXISTS khetbook
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE khetbook;

-- ── Portable "add column if it's missing yet" helper ──
-- Plain "ALTER TABLE ... ADD COLUMN IF NOT EXISTS ..." is not
-- understood by every MySQL/MariaDB version, so instead we check
-- information_schema first and only run the ALTER when needed. This
-- works the same on every server version, which is what actually
-- matters when the same script has to import cleanly on more than
-- one computer.
DELIMITER $$
DROP PROCEDURE IF EXISTS kb_add_col_if_missing $$
CREATE PROCEDURE kb_add_col_if_missing(
  IN p_table VARCHAR(64), IN p_column VARCHAR(64), IN p_ddl VARCHAR(255)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table AND COLUMN_NAME = p_column
  ) THEN
    SET @kb_ddl = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN ', p_ddl);
    PREPARE kb_stmt FROM @kb_ddl;
    EXECUTE kb_stmt;
    DEALLOCATE PREPARE kb_stmt;
  END IF;
END $$
DELIMITER ;

-- ── Users (farmers who log in to the client app) ──
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  first_name    VARCHAR(80)  DEFAULT '',
  last_name     VARCHAR(80)  DEFAULT '',
  email         VARCHAR(150) NOT NULL UNIQUE,
  state         VARCHAR(80),
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ── Admins (separate table: admin panel logins only) ──
-- Farmers (users) and admins used to share one table with an is_admin
-- flag. They are now two independent tables/logins.
CREATE TABLE IF NOT EXISTS admins (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  first_name    VARCHAR(80)  DEFAULT '',
  last_name     VARCHAR(80)  DEFAULT '',
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Safe to re-run on an older DB that doesn't have these yet:
ALTER TABLE users MODIFY first_name VARCHAR(80) DEFAULT '';
ALTER TABLE users MODIFY last_name  VARCHAR(80) DEFAULT '';
-- (is_admin flag removed — see kb_migrate_admins() near the end of this file)

-- ── Farms ──
CREATE TABLE IF NOT EXISTS farms (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  user_id        INT NOT NULL,
  farm_name      VARCHAR(120) NOT NULL,
  location       VARCHAR(180),
  area_acres     DECIMAL(10,2) DEFAULT 0,
  soil_type      VARCHAR(80),
  irrigation     VARCHAR(80),
  notes          TEXT,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ── Crops (includes harvest_quantity) ──
CREATE TABLE IF NOT EXISTS crops (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  farm_id       INT NOT NULL,
  name          VARCHAR(120) NOT NULL,
  planted_on    DATE,
  harvest_on    DATE,
  area_acres    DECIMAL(10,2) DEFAULT 0,
  seed_cost     DECIMAL(12,2) DEFAULT 0,
  expected_yield DECIMAL(12,2) DEFAULT 0,
  harvest_quantity DECIMAL(12,2) DEFAULT 0,
  status        VARCHAR(30) DEFAULT 'Growing',
  notes         TEXT,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CALL kb_add_col_if_missing('crops', 'harvest_quantity', 'harvest_quantity DECIMAL(12,2) DEFAULT 0 AFTER expected_yield');

-- ── Expenses ──
CREATE TABLE IF NOT EXISTS expenses (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  farm_id      INT NOT NULL,
  crop         VARCHAR(120),
  category     VARCHAR(60),
  description  VARCHAR(255),
  amount       DECIMAL(12,2) NOT NULL,
  spent_on     DATE NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ── Incomes ──
CREATE TABLE IF NOT EXISTS incomes (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  farm_id      INT NOT NULL,
  crop         VARCHAR(120),
  quantity     DECIMAL(12,2) DEFAULT 0,
  unit_price   DECIMAL(12,2) DEFAULT 0,
  total        DECIMAL(12,2) NOT NULL,
  buyer        VARCHAR(160),
  sold_on      DATE NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ── Market Prices (managed ONLY by the separate /admin panel;
--    the client app only reads from this table) ──
CREATE TABLE IF NOT EXISTS market_prices (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  crop_name    VARCHAR(100)   NOT NULL,
  image_url    VARCHAR(500)   DEFAULT NULL,
  market_name  VARCHAR(120)   NOT NULL,
  state        VARCHAR(100)   NOT NULL,
  min_price    DECIMAL(10,2)  NOT NULL DEFAULT 0,
  max_price    DECIMAL(10,2)  NOT NULL DEFAULT 0,
  avg_price    DECIMAL(10,2)  NOT NULL DEFAULT 0,
  unit         VARCHAR(30)    NOT NULL DEFAULT 'per quintal',
  is_active    TINYINT(1)     NOT NULL DEFAULT 1,
  created_at   TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_market_crop  (crop_name),
  INDEX idx_market_state (state),
  INDEX idx_market_name  (market_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Starter data so the module isn't empty on first load (edit/delete
-- freely from the Admin Panel once it's set up):
INSERT INTO market_prices (crop_name, image_url, market_name, state, min_price, max_price, avg_price, unit, is_active) VALUES
('Wheat',     'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=400&q=60', 'Rajkot Mandi',    'Gujarat',       2150.00, 2350.00, 2250.00, 'per quintal', 1),
('Cotton',    'https://images.unsplash.com/photo-1594623930572-300a3011d9ae?auto=format&fit=crop&w=400&q=60', 'Rajkot Mandi',    'Gujarat',       6800.00, 7200.00, 7000.00, 'per quintal', 1),
('Groundnut', 'https://images.unsplash.com/photo-1567892737950-30c4db37cd89?auto=format&fit=crop&w=400&q=60', 'Junagadh Mandi',  'Gujarat',       5600.00, 6100.00, 5850.00, 'per quintal', 1),
('Maize',     'https://images.unsplash.com/photo-1601593768799-76c95d16bb43?auto=format&fit=crop&w=400&q=60', 'Indore Mandi',    'Madhya Pradesh',1850.00, 2050.00, 1950.00, 'per quintal', 1),
('Soybean',   'https://images.unsplash.com/photo-1622383563227-04401ab4e5ea?auto=format&fit=crop&w=400&q=60', 'Indore Mandi',    'Madhya Pradesh',4200.00, 4550.00, 4375.00, 'per quintal', 1),
('Sugarcane', 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=400&q=60', 'Kolhapur Mandi',  'Maharashtra',   315.00,  340.00,  327.50,  'per quintal', 1);

-- ── Contact Messages (from the public Contact page) ──
CREATE TABLE IF NOT EXISTS contact_messages (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  mobile      VARCHAR(20)  NOT NULL,
  message     TEXT NOT NULL,
  is_read     TINYINT(1)   NOT NULL DEFAULT 0,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ── First admin account ──
-- Don't hand-write a password hash here. After importing this schema,
-- open admin/setup.php in your browser ONCE — it creates the first
-- admin user (email+password you choose) and then locks itself.


-- ── New feature tables (Crop Suggestion, Inventory, Labour, Weather) ──

-- ── 2. Soil-type based Crop Suggestion ─────────────────────────
CREATE TABLE IF NOT EXISTS crop_reference (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  crop_name         VARCHAR(80) NOT NULL,
  suitable_soil     VARCHAR(255) NOT NULL,   -- comma-separated, matches farms.soil_type values
  suitable_season   VARCHAR(80)  NOT NULL,   -- comma-separated: Kharif, Rabi, Zaid
  avg_duration_days INT NOT NULL DEFAULT 90,
  UNIQUE KEY uniq_crop_name (crop_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO crop_reference (crop_name, suitable_soil, suitable_season, avg_duration_days) VALUES
('Cotton',        'Black Cotton Soil (Regur)',                          'Kharif',        180),
('Groundnut',     'Sandy Loam,Red Soil',                                'Kharif',        110),
('Wheat',         'Alluvial Soil,Black Cotton Soil (Regur),Clay Soil',  'Rabi',          120),
('Bajra',         'Sandy Loam,Red Soil',                                'Kharif',        75),
('Jowar',         'Black Cotton Soil (Regur),Red Soil',                 'Kharif,Rabi',   100),
('Mustard',       'Alluvial Soil,Sandy Loam',                           'Rabi',          110),
('Castor',        'Sandy Loam,Black Cotton Soil (Regur)',               'Kharif,Rabi',   150),
('Sesame',        'Sandy Loam,Red Soil',                                'Kharif,Zaid',   90),
('Chickpea',      'Black Cotton Soil (Regur),Clay Soil',                'Rabi',          100),
('Cumin',         'Sandy Loam,Black Cotton Soil (Regur)',               'Rabi',          110),
('Maize',         'Alluvial Soil,Sandy Loam',                           'Kharif,Zaid',   90),
('Sugarcane',     'Alluvial Soil,Clay Soil',                            'Kharif,Zaid',   300);


-- ── 3. Inventory Management ────────────────────────────────────
CREATE TABLE IF NOT EXISTS inventory (
  id                   INT AUTO_INCREMENT PRIMARY KEY,
  farm_id              INT NOT NULL,
  item_name            VARCHAR(120) NOT NULL,
  category             ENUM('seed','fertilizer','pesticide','other','harvest') NOT NULL DEFAULT 'other',
  quantity             DECIMAL(10,2) NOT NULL DEFAULT 0,
  unit                 VARCHAR(20) NOT NULL DEFAULT 'kg',
  low_stock_threshold  DECIMAL(10,2) NOT NULL DEFAULT 5,
  purchase_date        DATE DEFAULT NULL,
  cost                 DECIMAL(10,2) NOT NULL DEFAULT 0,
  crop_id              INT DEFAULT NULL,
  created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
  FOREIGN KEY (crop_id) REFERENCES crops(id) ON DELETE SET NULL,
  INDEX idx_inventory_farm (farm_id),
  INDEX idx_inventory_category (category),
  INDEX idx_inventory_crop (crop_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ── 4. Labour Tracking ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS labour (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  farm_id      INT NOT NULL,
  worker_name  VARCHAR(120) NOT NULL,
  work_date    DATE NOT NULL,
  work_type    VARCHAR(80) NOT NULL,
  wage_amount  DECIMAL(10,2) NOT NULL DEFAULT 0,
  paid_status  ENUM('paid','unpaid') NOT NULL DEFAULT 'unpaid',
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
  INDEX idx_labour_farm (farm_id),
  INDEX idx_labour_date (work_date),
  INDEX idx_labour_paid (paid_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ── 5. Weather Widget ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS weather_log (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  farm_id   INT NOT NULL,
  date      DATE NOT NULL,
  temp      DECIMAL(5,2) DEFAULT NULL,
  rainfall  DECIMAL(6,2) DEFAULT NULL,
  humidity  INT DEFAULT NULL,
  wind      DECIMAL(6,2) DEFAULT NULL,
  `condition` VARCHAR(80) DEFAULT NULL,
  FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
  UNIQUE KEY uniq_farm_date (farm_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Separate admins from farmers (see notes above) ──
DROP PROCEDURE IF EXISTS kb_migrate_admins;
DELIMITER $$
CREATE PROCEDURE kb_migrate_admins()
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'is_admin') THEN
    -- 1. copy every old admin into `admins` (same password)
    INSERT IGNORE INTO admins (first_name, last_name, email, password_hash, created_at)
      SELECT first_name, last_name, email, password_hash, created_at FROM users WHERE is_admin = 1;
    -- 2. remove the old admin row from `users` ONLY if it owns no farms,
    --    so no farm / crop / expense / income record is ever lost
    DELETE FROM users
      WHERE is_admin = 1 AND NOT EXISTS (SELECT 1 FROM farms f WHERE f.user_id = users.id);
    -- 3. drop the obsolete flag column
    ALTER TABLE users DROP COLUMN is_admin;
  END IF;
END $$
DELIMITER ;
CALL kb_migrate_admins();
DROP PROCEDURE IF EXISTS kb_migrate_admins;

-- ── Make EVERY table use the same collation ──
-- Some tables used to be created with MariaDB's default
-- (utf8mb4_general_ci) while others used utf8mb4_unicode_ci. Joining
-- them (crops <-> crop_reference, used by the crops list) then fails with
-- "Illegal mix of collations" and the Crops/Dashboard/Harvest/Reports
-- pages show "Request failed (500)". Converting is safe to re-run and
-- keeps all existing rows.
ALTER TABLE crop_reference  CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE inventory       CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE labour          CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE market_prices   CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE weather_log     CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE users           CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE admins          CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE farms           CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE crops           CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE expenses        CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE incomes         CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE contact_messages CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ── Harvested-but-unsold produce lives in Inventory ──
-- Inventory is "what is in stock". Produce that was harvested but not
-- (fully) sold is stock too, so each harvested crop gets one inventory row
-- (category 'harvest', linked by crop_id). The app keeps it up to date:
-- harvest adds to it, every sale subtracts from it.
ALTER TABLE inventory MODIFY category ENUM('seed','fertilizer','pesticide','other','harvest') NOT NULL DEFAULT 'other';
CALL kb_add_col_if_missing('inventory', 'crop_id', 'crop_id INT NULL DEFAULT NULL');
CALL kb_add_col_if_missing('weather_log', 'humidity', 'humidity INT DEFAULT NULL');
CALL kb_add_col_if_missing('weather_log', 'wind', 'wind DECIMAL(6,2) DEFAULT NULL');

DROP PROCEDURE IF EXISTS kb_add_inventory_crop_fk;
DELIMITER $$
CREATE PROCEDURE kb_add_inventory_crop_fk()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
                 WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'inventory'
                   AND CONSTRAINT_NAME = 'fk_inventory_crop') THEN
    -- deleting a crop record keeps the stock row (it just becomes a normal item)
    ALTER TABLE inventory ADD CONSTRAINT fk_inventory_crop
      FOREIGN KEY (crop_id) REFERENCES crops(id) ON DELETE SET NULL;
  END IF;
END $$
DELIMITER ;
CALL kb_add_inventory_crop_fk();
DROP PROCEDURE IF EXISTS kb_add_inventory_crop_fk;

-- One-time backfill for crops that were harvested BEFORE this feature:
-- stock = harvested - already sold (never below 0). Safe to re-run.
INSERT INTO inventory (farm_id, item_name, category, quantity, unit, low_stock_threshold, crop_id)
SELECT c.farm_id, c.name, 'harvest',
       GREATEST(0, c.harvest_quantity - COALESCE((SELECT SUM(i.quantity) FROM incomes i WHERE i.farm_id = c.farm_id AND i.crop = c.name), 0)),
       'kg', 0, c.id
FROM crops c
WHERE c.harvest_quantity > 0
  AND NOT EXISTS (SELECT 1 FROM inventory v WHERE v.crop_id = c.id);


-- ── Website Settings (name + logo) — edited from Admin > Website Settings ──
CREATE TABLE IF NOT EXISTS site_settings (
  setting_key   VARCHAR(60) NOT NULL PRIMARY KEY,
  setting_value TEXT,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO site_settings (setting_key, setting_value) VALUES ('site_name','KhetBook'),('site_logo',''),('site_tagline','');

-- Clean up the helper procedure — it's only needed during this import.
DROP PROCEDURE IF EXISTS kb_add_col_if_missing;
