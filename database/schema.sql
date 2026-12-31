-- Chùa Xuân Phước — MySQL / MariaDB Schema (tương thích CloudPanel)
-- Mã hóa chuẩn tiếng Việt đầy đủ (utf8mb4_unicode_ci)

CREATE TABLE IF NOT EXISTS site_settings (
  id INT PRIMARY KEY DEFAULT 1,
  temple_name VARCHAR(180) NOT NULL,
  tagline VARCHAR(255) NOT NULL,
  hero_kicker VARCHAR(180) NOT NULL,
  hero_headline VARCHAR(255) NOT NULL,
  hero_subtitle TEXT NOT NULL,
  hero_image VARCHAR(512) NOT NULL,
  hero_caption VARCHAR(255) NOT NULL,
  about_title VARCHAR(255) NOT NULL,
  about_paragraphs LONGTEXT NOT NULL,
  about_image VARCHAR(512) NOT NULL,
  about_caption VARCHAR(255) NOT NULL,
  quote_text TEXT NOT NULL,
  quote_author VARCHAR(180) NOT NULL,
  opening_hours VARCHAR(180) NOT NULL,
  lunar_schedule_note VARCHAR(255) NOT NULL,
  address VARCHAR(255) NOT NULL,
  phone VARCHAR(60) NOT NULL,
  email VARCHAR(160) NOT NULL,
  bank_name VARCHAR(180) NOT NULL,
  bank_account_name VARCHAR(180) NOT NULL,
  bank_account_number VARCHAR(80) NOT NULL,
  bank_branch VARCHAR(180) NOT NULL,
  offering_note TEXT NOT NULL,
  seo_title VARCHAR(255) NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL,
  seo_image VARCHAR(512) NOT NULL DEFAULT '',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS articles (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL UNIQUE,
  category VARCHAR(80) NOT NULL,
  author VARCHAR(160) NOT NULL,
  published_at DATE NOT NULL,
  reading_time INT NOT NULL DEFAULT 4,
  status ENUM('published', 'draft') NOT NULL DEFAULT 'draft',
  featured TINYINT(1) NOT NULL DEFAULT 0,
  excerpt TEXT NOT NULL,
  content LONGTEXT NOT NULL,
  image_url VARCHAR(512) NOT NULL,
  image_caption VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_articles_status_date (status, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL UNIQUE,
  category VARCHAR(80) NOT NULL,
  solar_date DATE NOT NULL,
  lunar_date VARCHAR(120) NOT NULL,
  time_range VARCHAR(100) NOT NULL,
  location VARCHAR(255) NOT NULL,
  summary TEXT NOT NULL,
  description LONGTEXT NOT NULL,
  image_url VARCHAR(512) NOT NULL,
  allow_registration TINYINT(1) NOT NULL DEFAULT 1,
  capacity INT NOT NULL DEFAULT 100,
  status ENUM('upcoming', 'completed') NOT NULL DEFAULT 'upcoming',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_events_date (solar_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media_items (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  category VARCHAR(80) NOT NULL,
  caption TEXT NOT NULL,
  url VARCHAR(512) NOT NULL,
  source_type ENUM('local', 'upload', 'external') NOT NULL DEFAULT 'local',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_messages (
  id VARCHAR(64) PRIMARY KEY,
  full_name VARCHAR(160) NOT NULL,
  phone VARCHAR(60) NOT NULL,
  email VARCHAR(160) NOT NULL DEFAULT '',
  topic VARCHAR(100) NOT NULL,
  message TEXT NOT NULL,
  status ENUM('unread', 'read', 'resolved') NOT NULL DEFAULT 'unread',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS event_registrations (
  id VARCHAR(64) PRIMARY KEY,
  event_id VARCHAR(64) NOT NULL,
  event_title VARCHAR(255) NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  phone VARCHAR(60) NOT NULL,
  attendees INT NOT NULL DEFAULT 1,
  note TEXT NOT NULL,
  status ENUM('pending', 'confirmed', 'cancelled') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_reg_event (event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_credentials (
  id INT PRIMARY KEY DEFAULT 1,
  password_hash VARCHAR(255) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS buddhists (
  id VARCHAR(64) PRIMARY KEY,
  full_name VARCHAR(160) NOT NULL,
  dharma_name VARCHAR(120) NOT NULL DEFAULT '',
  phone VARCHAR(60) NOT NULL,
  email VARCHAR(160) NOT NULL DEFAULT '',
  birth_year INT NULL,
  address VARCHAR(255) NOT NULL DEFAULT '',
  group_name VARCHAR(120) NOT NULL DEFAULT 'Phật tử tại gia',
  has_taken_refuge TINYINT(1) NOT NULL DEFAULT 0,
  life_status ENUM('living', 'deceased') NOT NULL DEFAULT 'living',
  death_lunar_date VARCHAR(120) NOT NULL DEFAULT '',
  note TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_buddhists_group (group_name),
  INDEX idx_buddhists_refuge_life (has_taken_refuge, life_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS prayer_requests (
  id VARCHAR(64) PRIMARY KEY,
  registration_code VARCHAR(40) NOT NULL DEFAULT '',
  type ENUM('cau_an', 'cau_sieu') NOT NULL DEFAULT 'cau_an',
  requester_name VARCHAR(160) NOT NULL,
  phone VARCHAR(60) NOT NULL,
  address VARCHAR(255) NOT NULL DEFAULT '',
  names_list TEXT NOT NULL,
  note TEXT NOT NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 0,
  pending_edit_json LONGTEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_prayers_type (type),
  INDEX idx_prayers_reg_code (registration_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
