import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { assertRuntimeConfig, config } from './config.js';
import { setupSocket } from './socket.js';
import { requireAuth } from './services/auth.js';
import instancesRouter from './routes/instances.js';
import webhooksRouter from './routes/webhooks.js';
import modelsRouter from './routes/models.js';
import authRouter, { socketAuthMiddleware } from './routes/auth.js';

assertRuntimeConfig();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, '../public');
const hasFrontendBuild = fs.existsSync(path.join(publicDir, 'index.html'));

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  },
});

app.set('io', io);
io.use(socketAuthMiddleware);
setupSocket(io);

app.use(
  cors({
    origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
  })
);
app.use(express.json({ limit: '15mb' }));

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'whatsapp-gateway',
    frontend: hasFrontendBuild,
  });
});

app.use('/api/auth', authRouter);
app.use('/api/webhooks', webhooksRouter);
app.use('/api/instances', requireAuth, instancesRouter);
app.use('/api/models', requireAuth, modelsRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

if (hasFrontendBuild) {
  app.use(express.static(publicDir));
  app.get(/^(?!\/api(?:\/|$)|\/socket\.io(?:\/|$)|\/health(?:\/|$)).*/, (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Internal server error',
    details: err.data || undefined,
  });
});

server.listen(config.port, () => {
  console.log(`WhatsApp Gateway (monolith) listening on :${config.port}`);
  if (hasFrontendBuild) {
    console.log(`Serving UI from ${publicDir}`);
  } else {
    console.log('No frontend build found (backend/public). Run `npm run build` or use Vite dev.');
  }
});
