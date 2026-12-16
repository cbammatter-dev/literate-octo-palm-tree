import { Router } from 'express';
import { getInstanceByName, updateInstanceStatus } from '../services/instances.js';
import { extractIncomingText, saveMessage } from '../services/messages.js';
import { handleIncomingForBot } from '../services/chatbot.js';
import { extractQrBase64 } from '../services/evolution.js';
import { logBotEvent } from '../services/botEvents.js';

const router = Router();

function normalizeEventName(event) {
  return String(event || '')
    .toLowerCase()
    .replace(/_/g, '.');
}

function unwrapMessages(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.messages)) return data.messages;
  return [data];
}

function resolveInstanceName(req) {
  const fromParams = req.params?.instanceName;
  if (fromParams) return decodeURIComponent(fromParams);

  const body = req.body || {};
  const candidates = [
    body.instance,
    body.instanceName,
    body?.data?.instance,
    body?.data?.instanceName,
    body?.data?.instance?.instanceName,
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

async function handleEvolutionWebhook(req, res, instanceName) {
  try {
    if (!instanceName) {
      return res.status(400).json({ error: 'Missing instance name' });
    }

    const instance = await getInstanceByName(instanceName);
    if (!instance) {
      console.warn(`Webhook for unknown instance: ${instanceName}`);
      return res.status(404).json({ error: 'Unknown instance' });
    }

    // Ack immediately so Evolution does not retry while we process.
    res.status(200).json({ received: true });

    const event = normalizeEventName(req.body?.event || req.body?.type);
    const data = req.body?.data ?? req.body;
    const io = req.app.get('io');
    const room = instance.evolution_instance_name;

    if (event === 'qrcode.updated') {
      const qr =
        extractQrBase64(data?.qrcode) ||
        extractQrBase64(data) ||
        extractQrBase64(req.body);

      if (qr) {
        await updateInstanceStatus(room, 'qr_pending', { lastQrBase64: qr });
        io?.to(room).emit('qr', { base64: qr, instanceName: room });
      }
      return;
    }

    if (event === 'connection.update') {
      const state = String(
        data?.state || data?.connection || data?.status || data?.instance?.state || ''
      )
        .toLowerCase()
        .trim();

      if (['open', 'connected', 'online'].includes(state)) {
        const phone =
          data?.instance?.ownerJid?.split('@')[0] ||
          data?.wuid?.split('@')[0] ||
          data?.ownerJid?.split('@')[0] ||
          String(req.body?.sender || '')
            .split('@')[0] ||
          instance.phone_number ||
          null;

        const updated = await updateInstanceStatus(room, 'connected', {
          phoneNumber: phone,
          lastQrBase64: null,
        });
        io?.to(room).emit('connected', {
          instanceName: room,
          phoneNumber: updated?.phone_number || phone,
        });
      } else if (['close', 'closed', 'disconnected', 'logout'].includes(state)) {
        await updateInstanceStatus(room, 'disconnected');
        io?.to(room).emit('disconnected', { instanceName: room });
      }
      return;
    }

    if (event === 'messages.upsert') {
      const items = unwrapMessages(data);

      for (const item of items) {
        const key = item.key || {};
        const remoteJid = key.remoteJid || item.remoteJid;
        if (!remoteJid || remoteJid === 'status@broadcast') continue;

        const fromMe = Boolean(key.fromMe);
        const { content, messageType } = extractIncomingText(item);
        const evolutionMessageId = key.id || item.messageId || null;

        if (!content && messageType === 'unknown') {
          await logBotEvent({
            instanceId: instance.id,
            remoteJid,
            level: 'info',
            eventType: 'message_ignored_unknown',
            title: 'Webhook ignorado: tipo de mensaje desconocido / sin texto',
            detail: 'No se pudo extraer contenido útil del payload.',
            payload: { fromMe, messageType, evolutionMessageId },
            io,
            room,
          });
          continue;
        }

        if (evolutionMessageId) {
          const { query } = await import('../db/pool.js');
          const existing = await query(
            'SELECT id FROM messages WHERE evolution_message_id = ? AND instance_id = ? LIMIT 1',
            [evolutionMessageId, instance.id]
          );
          if (existing.length) {
            continue;
          }
        }

        const saved = await saveMessage({
          instanceId: instance.id,
          remoteJid,
          direction: fromMe ? 'out' : 'in',
          content,
          messageType,
          evolutionMessageId,
          botReplied: false,
          pushName: item.pushName || null,
        });

        await logBotEvent({
          instanceId: instance.id,
          remoteJid,
          level: 'info',
          eventType: fromMe ? 'message_outgoing' : 'message_received',
          title: fromMe ? 'Mensaje saliente registrado' : 'Mensaje entrante recibido',
          detail: content?.slice?.(0, 280) || `(${messageType})`,
          payload: {
            messageType,
            evolutionMessageId,
            pushName: item.pushName || null,
            dbMessageId: saved?.id || null,
          },
          io,
          room,
        });

        io?.to(room).emit('message', saved);

        if (!fromMe) {
          try {
            await handleIncomingForBot({
              instance,
              remoteJid,
              content,
              messageType,
              io,
              pushName: item.pushName || null,
            });
          } catch (botErr) {
            console.error('Chatbot error:', botErr.message);
            io?.to(room).emit('bot_error', {
              instanceName: room,
              remoteJid,
              error: botErr.message,
            });
          }
        }
      }
    }
  } catch (err) {
    console.error('Webhook error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Webhook processing failed' });
    }
  }
}

// Global Evolution webhook (WEBHOOK_GLOBAL_URL) — instance comes in the body.
router.post('/evolution', async (req, res) => {
  const instanceName = resolveInstanceName(req);
  return handleEvolutionWebhook(req, res, instanceName);
});

// Per-instance webhook — /api/webhooks/evolution/:instanceName
router.post('/evolution/:instanceName', async (req, res) => {
  const instanceName = resolveInstanceName(req);
  return handleEvolutionWebhook(req, res, instanceName);
});

export default router;
