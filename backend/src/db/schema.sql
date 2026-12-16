CREATE TABLE IF NOT EXISTS instances (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  evolution_instance_name VARCHAR(120) NOT NULL UNIQUE,
  status ENUM('created', 'qr_pending', 'connected', 'disconnected') NOT NULL DEFAULT 'created',
  phone_number VARCHAR(40) NULL,
  last_qr_base64 LONGTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS messages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  instance_id INT UNSIGNED NOT NULL,
  remote_jid VARCHAR(120) NOT NULL,
  direction ENUM('in', 'out') NOT NULL,
  content TEXT NULL,
  message_type VARCHAR(40) NOT NULL DEFAULT 'text',
  evolution_message_id VARCHAR(120) NULL,
  bot_replied TINYINT(1) NOT NULL DEFAULT 0,
  push_name VARCHAR(120) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_messages_instance
    FOREIGN KEY (instance_id) REFERENCES instances(id) ON DELETE CASCADE,
  INDEX idx_messages_instance_jid_created (instance_id, remote_jid, created_at),
  INDEX idx_messages_evolution_id (evolution_message_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS whitelist (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  instance_id INT UNSIGNED NOT NULL,
  jid VARCHAR(120) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_whitelist_instance
    FOREIGN KEY (instance_id) REFERENCES instances(id) ON DELETE CASCADE,
  UNIQUE KEY uq_whitelist_instance_jid (instance_id, jid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blacklist (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  instance_id INT UNSIGNED NOT NULL,
  jid VARCHAR(120) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_blacklist_instance
    FOREIGN KEY (instance_id) REFERENCES instances(id) ON DELETE CASCADE,
  UNIQUE KEY uq_blacklist_instance_jid (instance_id, jid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS llm_models (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  provider ENUM('gemini', 'openai', 'anthropic', 'groq') NOT NULL,
  model_id VARCHAR(120) NOT NULL,
  api_key TEXT NOT NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_llm_provider_model (provider, model_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bot_config (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  instance_id INT UNSIGNED NOT NULL UNIQUE,
  system_prompt TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  ignore_groups TINYINT(1) NOT NULL DEFAULT 0,
  temperature DECIMAL(3,2) NOT NULL DEFAULT 0.70,
  model VARCHAR(80) NOT NULL DEFAULT 'gemini-2.0-flash',
  llm_model_id INT UNSIGNED NULL,
  max_history INT UNSIGNED NOT NULL DEFAULT 20,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bot_config_instance
    FOREIGN KEY (instance_id) REFERENCES instances(id) ON DELETE CASCADE,
  CONSTRAINT fk_bot_config_llm_model
    FOREIGN KEY (llm_model_id) REFERENCES llm_models(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS paused_chats (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  instance_id INT UNSIGNED NOT NULL,
  remote_jid VARCHAR(120) NOT NULL,
  reason VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_paused_chats_instance
    FOREIGN KEY (instance_id) REFERENCES instances(id) ON DELETE CASCADE,
  UNIQUE KEY uq_paused_instance_jid (instance_id, remote_jid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bot_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  instance_id INT UNSIGNED NOT NULL,
  remote_jid VARCHAR(120) NULL,
  level ENUM('info', 'warn', 'error', 'success') NOT NULL DEFAULT 'info',
  event_type VARCHAR(60) NOT NULL,
  title VARCHAR(255) NOT NULL,
  detail TEXT NULL,
  payload_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bot_events_instance
    FOREIGN KEY (instance_id) REFERENCES instances(id) ON DELETE CASCADE,
  INDEX idx_bot_events_instance_created (instance_id, created_at DESC),
  INDEX idx_bot_events_instance_level (instance_id, level, created_at DESC),
  INDEX idx_bot_events_instance_type (instance_id, event_type, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(80) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sessions_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_sessions_token (token),
  INDEX idx_sessions_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
