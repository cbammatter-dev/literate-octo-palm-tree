import { query } from '../db/pool.js';
import { getConnectionState, jidToNumber, sendTextMessage } from './evolution.js';

function mapSendError(err) {
  const raw = String(err?.message || err || '');
  const lower = raw.toLowerCase();
  if (lower.includes('not connected') || lower.includes('connection closed') || lower.includes('close')) {
    return Object.assign(
      new Error('WhatsApp no está conectado. Andá a Vinculación y escaneá el QR.'),
      { status: 409, data: err?.data }
    );
  }
  if (lower.includes("reading 'id'") || lower.includes('undefined')) {
    return Object.assign(
      new Error(
        'La sesión de WhatsApp no está lista para enviar. Reconectá la instancia y volvé a intentar.'
      ),
      { status: 503, data: err?.data }
    );
  }
  return Object.assign(new Error(raw || 'No se pudo enviar el mensaje'), {
    status: err?.status || 502,
    data: err?.data,
  });
}

export async function saveMessage({
  instanceId,
  remoteJid,
  direction,
  content,
  messageType = 'text',
  evolutionMessageId = null,
  botReplied = false,
  pushName = null,
}) {
  const result = await query(
    `INSERT INTO messages
      (instance_id, remote_jid, direction, content, message_type, evolution_message_id, bot_replied, push_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      instanceId,
      remoteJid,
      direction,
      content,
      messageType,
      evolutionMessageId,
      botReplied ? 1 : 0,
      pushName,
    ]
  );

  const rows = await query('SELECT * FROM messages WHERE id = ?', [result.insertId]);
  return rows[0];
}

export async function getConversationHistory(instanceId, remoteJid, limit = 20) {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const rows = await query(
    `SELECT direction, content, created_at
     FROM messages
     WHERE instance_id = ? AND remote_jid = ? AND content IS NOT NULL AND content <> ''
     ORDER BY created_at DESC
     LIMIT ${safeLimit}`,
    [instanceId, remoteJid]
  );

  return rows.reverse();
}

export async function listConversations(instanceId) {
  return query(
    `SELECT
       m.remote_jid,
       MAX(m.created_at) AS last_message_at,
       SUBSTRING_INDEX(GROUP_CONCAT(m.content ORDER BY m.created_at DESC SEPARATOR '\n'), '\n', 1) AS last_content,
       SUBSTRING_INDEX(GROUP_CONCAT(IFNULL(m.push_name, '') ORDER BY m.created_at DESC SEPARATOR '\n'), '\n', 1) AS push_name,
       COUNT(*) AS message_count
     FROM messages m
     WHERE m.instance_id = ?
     GROUP BY m.remote_jid
     ORDER BY last_message_at DESC`,
    [instanceId]
  );
}

export async function listMessages(instanceId, remoteJid, limit = 100) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  return query(
    `SELECT *
     FROM messages
     WHERE instance_id = ? AND remote_jid = ?
     ORDER BY created_at ASC
     LIMIT ${safeLimit}`,
    [instanceId, remoteJid]
  );
}

export async function sendMessage(instanceName, jid, text, { instanceId, botReplied = false } = {}) {
  const number = jidToNumber(jid);
  if (!number) {
    throw Object.assign(new Error('Número de destino inválido'), { status: 400 });
  }

  try {
    const connection = await getConnectionState(instanceName);
    const state = String(
      connection?.instance?.state || connection?.state || connection?.status || ''
    )
      .toLowerCase()
      .trim();
    if (state && !['open', 'connected', 'online'].includes(state)) {
      throw Object.assign(
        new Error(
          `WhatsApp no está conectado (estado: ${state}). Andá a Vinculación y escaneá el QR.`
        ),
        { status: 409 }
      );
    }
  } catch (err) {
    if (err.status === 409) throw err;
    console.warn('Could not verify Evolution connection before send:', err.message);
  }

  let response;
  try {
    response = await sendTextMessage(instanceName, number, text);
  } catch (err) {
    console.error('Evolution sendText failed:', err.message, err.data || '');
    throw mapSendError(err);
  }

  let saved = null;
  if (instanceId) {
    saved = await saveMessage({
      instanceId,
      remoteJid: jid.includes('@') ? jid : `${number}@s.whatsapp.net`,
      direction: 'out',
      content: text,
      messageType: 'text',
      evolutionMessageId:
        response?.key?.id ||
        response?.message?.key?.id ||
        response?.messageId ||
        null,
      botReplied,
    });
  }

  return { response, message: saved };
}

export function extractIncomingText(messagePayload) {
  if (!messagePayload) return { content: null, messageType: 'unknown' };

  const msg = messagePayload.message || messagePayload;
  if (msg.conversation) {
    return { content: msg.conversation, messageType: 'text' };
  }
  if (msg.extendedTextMessage?.text) {
    return { content: msg.extendedTextMessage.text, messageType: 'text' };
  }
  if (msg.imageMessage) {
    return {
      content: msg.imageMessage.caption || '[image]',
      messageType: 'image',
    };
  }
  if (msg.videoMessage) {
    return {
      content: msg.videoMessage.caption || '[video]',
      messageType: 'video',
    };
  }
  if (msg.audioMessage) {
    return { content: '[audio]', messageType: 'audio' };
  }
  if (msg.documentMessage) {
    return {
      content: msg.documentMessage.fileName || '[document]',
      messageType: 'document',
    };
  }
  if (msg.stickerMessage) {
    return { content: '[sticker]', messageType: 'sticker' };
  }

  return { content: null, messageType: 'unknown' };
}
