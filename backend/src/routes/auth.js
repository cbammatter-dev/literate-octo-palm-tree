import { Router } from 'express';
import {
  destroySession,
  extractBearerToken,
  getSessionUser,
  login,
  publicUser,
  requireAuth,
} from '../services/auth.js';

const router = Router();

router.post('/login', async (req, res, next) => {
  try {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (!username || !password) {
      return res.status(400).json({ error: 'username and password are required' });
    }
    const result = await login(username, password);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/logout', async (req, res, next) => {
  try {
    const token = extractBearerToken(req);
    await destroySession(token);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export async function socketAuthMiddleware(socket, next) {
  try {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '') ||
      socket.handshake.query?.token;
    const user = await getSessionUser(token);
    if (!user) {
      return next(new Error('Unauthorized'));
    }
    socket.user = publicUser(user);
    next();
  } catch (err) {
    next(err);
  }
}

export default router;
