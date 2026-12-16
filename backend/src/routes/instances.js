import { Router } from 'express';
import {
  createInstance,
  getInstanceById,
  getLists,
  listInstances,
  removeInstance,
  addListEntry,
  removeListEntry,
  syncInstanceConnection,
  reconnectInstance,
} from '../services/instances.js';
import {
  getBotConfig,
  upsertBotConfig,
  pauseChat,
  resumeChat,
  listPausedChats,
  getBotDiagnostics,
} from '../services/chatbot.js';
import { clearBotEvents, listBotEvents } from '../services/botEvents.js';
import { listConversations, listMessages, sendMessage } from '../services/messages.js';
import { normalizeJid } from '../services/evolution.js';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const instances = await listInstances();
    res.json(instances);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, evolutionInstanceName } = req.body || {};
    if (!name?.trim() && !evolutionInstanceName?.trim()) {
      return res.status(400).json({ error: 'name is required' });
    }

    const result = await createInstance({
      name: name?.trim(),
      evolutionInstanceName: evolutionInstanceName?.trim(),
    });

    res.status(201).json({
      instance: result.instance,
      qr: result.qr,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    res.json(instance);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/sync', async (req, res, next) => {
  try {
    const instance = await syncInstanceConnection(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });

    const io = req.app.get('io');
    const room = instance.evolution_instance_name;

    if (instance.status === 'connected') {
      io?.to(room).emit('connected', {
        instanceName: room,
        phoneNumber: instance.phone_number,
      });
    } else if (instance.status === 'disconnected') {
      io?.to(room).emit('disconnected', { instanceName: room });
    } else if (instance.last_qr_base64) {
      io?.to(room).emit('qr', {
        base64: instance.last_qr_base64,
        instanceName: room,
      });
    }

    res.json(instance);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reconnect', async (req, res, next) => {
  try {
    const instance = await reconnectInstance(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });

    const io = req.app.get('io');
    const room = instance.evolution_instance_name;

    io?.to(room).emit('disconnected', { instanceName: room });
    if (instance.last_qr_base64) {
      io?.to(room).emit('qr', {
        base64: instance.last_qr_base64,
        instanceName: room,
      });
    }

    res.json(instance);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const instance = await removeInstance(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/conversations', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    const conversations = await listConversations(instance.id);
    res.json(conversations);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/messages', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    const remoteJid = normalizeJid(req.query.remoteJid);
    if (!remoteJid) return res.status(400).json({ error: 'remoteJid is required' });
    const messages = await listMessages(instance.id, remoteJid);
    res.json(messages);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/messages', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });

    const { remoteJid, text } = req.body || {};
    if (!remoteJid || !text?.trim()) {
      return res.status(400).json({ error: 'remoteJid and text are required' });
    }

    const jid = normalizeJid(remoteJid);
    const { message } = await sendMessage(instance.evolution_instance_name, jid, text.trim(), {
      instanceId: instance.id,
      botReplied: false,
    });

    const io = req.app.get('io');
    if (message && io) {
      io.to(instance.evolution_instance_name).emit('message', message);
    }

    res.status(201).json(message);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/bot-config', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    let botConfig = await getBotConfig(instance.id);
    if (!botConfig) {
      botConfig = await upsertBotConfig(instance.id, {});
    }
    res.json(botConfig);
  } catch (err) {
    next(err);
  }
});

router.put('/:id/bot-config', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    const botConfig = await upsertBotConfig(instance.id, req.body || {});
    res.json(botConfig);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/bot-diagnostics', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    res.json(await getBotDiagnostics(instance));
  } catch (err) {
    next(err);
  }
});

router.get('/:id/bot-events', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    const events = await listBotEvents(instance.id, {
      limit: req.query.limit,
      level: req.query.level || null,
    });
    res.json(events);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/bot-events', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    await clearBotEvents(instance.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/lists', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    res.json(await getLists(instance.id));
  } catch (err) {
    next(err);
  }
});

router.post('/:id/whitelist', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    if (!req.body?.jid) return res.status(400).json({ error: 'jid is required' });
    const whitelist = await addListEntry('whitelist', instance.id, req.body.jid);
    res.status(201).json(whitelist);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/whitelist/:entryId', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    const whitelist = await removeListEntry('whitelist', instance.id, req.params.entryId);
    res.json(whitelist);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/blacklist', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    if (!req.body?.jid) return res.status(400).json({ error: 'jid is required' });
    const blacklist = await addListEntry('blacklist', instance.id, req.body.jid);
    res.status(201).json(blacklist);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/blacklist/:entryId', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    const blacklist = await removeListEntry('blacklist', instance.id, req.params.entryId);
    res.json(blacklist);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/paused-chats', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    res.json(await listPausedChats(instance.id));
  } catch (err) {
    next(err);
  }
});

router.post('/:id/paused-chats', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    if (!req.body?.remoteJid) return res.status(400).json({ error: 'remoteJid is required' });
    await pauseChat(instance.id, req.body.remoteJid, req.body.reason || 'human_takeover');
    res.status(201).json(await listPausedChats(instance.id));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/paused-chats', async (req, res, next) => {
  try {
    const instance = await getInstanceById(req.params.id);
    if (!instance) return res.status(404).json({ error: 'Instance not found' });
    if (!req.query?.remoteJid) return res.status(400).json({ error: 'remoteJid is required' });
    await resumeChat(instance.id, req.query.remoteJid);
    res.json(await listPausedChats(instance.id));
  } catch (err) {
    next(err);
  }
});

export default router;
