import { query } from '../db/pool.js';

export async function logBotEvent({
  instanceId,
  remoteJid = null,
  level = 'info',
  eventType,
  title,
  detail = null,
  payload = null,
  io = null,
  room = null,
}) {
  const result = await query(
    `INSERT INTO bot_events (instance_id, remote_jid, level, event_type, title, detail, payload_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      instanceId,
      remoteJid,
      level,
      eventType,
      title,
      detail,
      payload ? JSON.stringify(payload) : null,
    ]
  );

  const event = {
    id: result.insertId,
    instance_id: instanceId,
    remote_jid: remoteJid,
    level,
    event_type: eventType,
    title,
    detail,
    payload_json: payload,
    created_at: new Date().toISOString(),
  };

  if (io && room) {
    io.to(room).emit('bot_event', event);
  }

  return event;
}

export async function listBotEvents(instanceId, { limit = 100, level = null } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const params = [instanceId];
  let sql = `SELECT * FROM bot_events WHERE instance_id = ?`;

  if (level) {
    sql += ' AND level = ?';
    params.push(level);
  }

  sql += ' ORDER BY created_at DESC, id DESC LIMIT ?';
  params.push(safeLimit);

  const rows = await query(sql, params);
  return rows.map((row) => ({
    ...row,
    payload_json:
      typeof row.payload_json === 'string' ? safeJson(row.payload_json) : row.payload_json,
  }));
}

function safeJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export async function clearBotEvents(instanceId) {
  await query('DELETE FROM bot_events WHERE instance_id = ?', [instanceId]);
}

export async function getBotEventStats(instanceId) {
  const rows = await query(
    `SELECT
       SUM(CASE WHEN created_at >= (NOW() - INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS events_24h,
       SUM(CASE WHEN level = 'error' AND created_at >= (NOW() - INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS errors_24h,
       SUM(CASE WHEN event_type = 'message_received' AND created_at >= (NOW() - INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS incoming_24h,
       SUM(CASE WHEN event_type = 'reply_sent' AND created_at >= (NOW() - INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS replies_24h,
       SUM(CASE WHEN event_type LIKE 'bot_skipped%' AND created_at >= (NOW() - INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS skipped_24h
     FROM bot_events
     WHERE instance_id = ?`,
    [instanceId]
  );

  const counts = rows[0] || {};
  return {
    events_24h: Number(counts.events_24h || 0),
    errors_24h: Number(counts.errors_24h || 0),
    incoming_24h: Number(counts.incoming_24h || 0),
    replies_24h: Number(counts.replies_24h || 0),
    skipped_24h: Number(counts.skipped_24h || 0),
  };
}
