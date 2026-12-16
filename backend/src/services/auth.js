import { randomBytes, scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { query } from '../db/pool.js';

const scryptAsync = promisify(scrypt);
const SESSION_DAYS = 14;

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scryptAsync(String(password), salt, 64);
  return `${salt}:${Buffer.from(derived).toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (!storedHash || !String(storedHash).includes(':')) return false;
  const [salt, hashHex] = String(storedHash).split(':');
  if (!salt || !hashHex) return false;
  const derived = await scryptAsync(String(password), salt, 64);
  const hashBuf = Buffer.from(hashHex, 'hex');
  const derivedBuf = Buffer.from(derived);
  if (hashBuf.length !== derivedBuf.length) return false;
  return timingSafeEqual(hashBuf, derivedBuf);
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    created_at: row.created_at,
  };
}

export async function findUserByUsername(username) {
  const rows = await query('SELECT * FROM users WHERE username = ? LIMIT 1', [
    String(username || '').trim(),
  ]);
  return rows[0] || null;
}

export async function findUserById(id) {
  const rows = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
}

export async function ensureDefaultAdmin() {
  const username = process.env.DEFAULT_ADMIN_USER || 'admin';
  let password = process.env.DEFAULT_ADMIN_PASSWORD;
  const existing = await findUserByUsername(username);
  if (existing) return publicUser(existing);

  if (!password) {
    password = randomBytes(12).toString('base64url');
    console.warn(
      `[auth] DEFAULT_ADMIN_PASSWORD was not set. Generated a one-time password for "${username}": ${password}`
    );
  }

  const passwordHash = await hashPassword(password);
  const result = await query(
    'INSERT INTO users (username, password_hash) VALUES (?, ?)',
    [username, passwordHash]
  );
  return publicUser(await findUserById(result.insertId));
}

export async function createSession(userId) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await query('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)', [
    userId,
    token,
    expiresAt,
  ]);
  return { token, expiresAt };
}

export async function destroySession(token) {
  if (!token) return;
  await query('DELETE FROM sessions WHERE token = ?', [token]);
}

export async function getSessionUser(token) {
  if (!token) return null;
  const rows = await query(
    `SELECT u.*
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > NOW()
     LIMIT 1`,
    [token]
  );
  return rows[0] || null;
}

export async function login(username, password) {
  const user = await findUserByUsername(username);
  if (!user) {
    throw Object.assign(new Error('Usuario o contraseña incorrectos'), { status: 401 });
  }
  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) {
    throw Object.assign(new Error('Usuario o contraseña incorrectos'), { status: 401 });
  }
  const session = await createSession(user.id);
  return { user: publicUser(user), token: session.token, expiresAt: session.expiresAt };
}

export function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  if (req.headers['x-auth-token']) return String(req.headers['x-auth-token']).trim();
  if (req.query?.token) return String(req.query.token).trim();
  return null;
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    const user = await getSessionUser(token);
    if (!user) {
      return res.status(401).json({ error: 'No autenticado' });
    }
    req.user = publicUser(user);
    req.authToken = token;
    next();
  } catch (err) {
    next(err);
  }
}
