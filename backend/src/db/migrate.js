import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { getPool } from './pool.js';
import { ensureDefaultAdmin } from '../services/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(rootDir, '.env') });
dotenv.config({ path: path.join(rootDir, 'backend', '.env') });

async function columnExists(connection, table, column) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS total
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [table, column]
  );
  return Number(rows[0].total) > 0;
}

async function ensureSchema(connection) {
  if (!(await columnExists(connection, 'bot_config', 'llm_model_id'))) {
    await connection.query(
      `ALTER TABLE bot_config
       ADD COLUMN llm_model_id INT UNSIGNED NULL AFTER model`
    );
    console.log('OK: ALTER bot_config ADD llm_model_id');
  }

  if (!(await columnExists(connection, 'bot_config', 'ignore_groups'))) {
    await connection.query(
      `ALTER TABLE bot_config
       ADD COLUMN ignore_groups TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active`
    );
    console.log('OK: ALTER bot_config ADD ignore_groups');
  }

  // Expand providers for existing DBs (gemini/groq → + openai/anthropic)
  try {
    await connection.query(
      `ALTER TABLE llm_models
       MODIFY COLUMN provider ENUM('gemini', 'openai', 'anthropic', 'groq') NOT NULL`
    );
    console.log('OK: ALTER llm_models provider ENUM');
  } catch (err) {
    console.warn('provider ENUM note:', err.message);
  }

  // FK may already exist on fresh installs from schema.sql
  try {
    await connection.query(
      `ALTER TABLE bot_config
       ADD CONSTRAINT fk_bot_config_llm_model
       FOREIGN KEY (llm_model_id) REFERENCES llm_models(id) ON DELETE SET NULL`
    );
    console.log('OK: ALTER bot_config ADD FK llm_model_id');
  } catch (err) {
    if (!String(err.message).includes('Duplicate') && err.errno !== 1826) {
      if (![1005, 1215, 1826].includes(err.errno) && err.code !== 'ER_DUP_KEYNAME') {
        console.warn('FK llm_model_id note:', err.message);
      }
    }
  }
}

async function seedModels(connection) {
  const seeds = [];
  if (process.env.GEMINI_API_KEY) {
    seeds.push([
      'Gemini 2.0 Flash',
      'gemini',
      'gemini-2.0-flash',
      process.env.GEMINI_API_KEY,
      1,
    ]);
  }
  if (process.env.OPENAI_API_KEY) {
    seeds.push(['GPT-4o mini', 'openai', 'gpt-4o-mini', process.env.OPENAI_API_KEY, 1]);
  }
  if (process.env.ANTHROPIC_API_KEY) {
    seeds.push([
      'Claude Sonnet',
      'anthropic',
      'claude-sonnet-4-20250514',
      process.env.ANTHROPIC_API_KEY,
      1,
    ]);
  }
  if (process.env.GROQ_API_KEY) {
    const groqKey = process.env.GROQ_API_KEY;
    // Models verified against a live Groq key (Llama enterprise-only on many accounts).
    seeds.push(['Groq GPT OSS 20B', 'groq', 'openai/gpt-oss-20b', groqKey, 1]);
    seeds.push(['Groq GPT OSS 120B', 'groq', 'openai/gpt-oss-120b', groqKey, 1]);
    seeds.push(['Groq Qwen3.6 27B', 'groq', 'qwen/qwen3.6-27b', groqKey, 1]);
    seeds.push(['Groq Qwen3.8 27B', 'groq', 'qwen/qwen3.8-27b', groqKey, 1]);
  }

  for (const row of seeds) {
    await connection.query(
      `INSERT INTO llm_models (name, provider, model_id, api_key, is_enabled)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE api_key = VALUES(api_key), is_enabled = VALUES(is_enabled)`,
      row
    );
    console.log(`OK: seeded/updated llm model ${row[0]}`);
  }

  if (!seeds.length) {
    console.log('OK: no env API keys to seed (manage models from the UI)');
  }
}

async function migrate() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required to run migrations');
  }

  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  const statements = sql
    .split(/;\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const pool = getPool();
  const connection = await pool.getConnection();

  try {
    for (const statement of statements) {
      await connection.query(statement);
      console.log('OK:', statement.slice(0, 60).replace(/\s+/g, ' ') + '...');
    }
    await ensureSchema(connection);
    await seedModels(connection);
    connection.release();

    const admin = await ensureDefaultAdmin();
    console.log(`OK: default admin ready (${admin.username})`);
    console.log('Migrations completed successfully.');
  } catch (err) {
    try {
      connection.release();
    } catch {
      // already released
    }
    throw err;
  } finally {
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
