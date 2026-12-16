import { query } from '../db/pool.js';
import {
  createEvolutionInstance,
  deleteEvolutionInstance,
  extractQrBase64,
  getConnectionState,
  getInstanceQrCode,
  logoutEvolutionInstance,
  normalizeJid,
  setInstanceWebhook,
} from './evolution.js';
import { upsertBotConfig } from './chatbot.js';

function slugify(name) {
  const base = String(name || 'instance')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = Date.now().toString(36).slice(-5);
  return `${base || 'instance'}-${suffix}`;
}

export async function listInstances() {
  return query('SELECT * FROM instances ORDER BY created_at DESC');
}

export async function getInstanceByName(evolutionInstanceName) {
  const rows = await query(
    'SELECT * FROM instances WHERE evolution_instance_name = ?',
    [evolutionInstanceName]
  );
  return rows[0] || null;
}

export async function getInstanceById(id) {
  const rows = await query('SELECT * FROM instances WHERE id = ?', [id]);
  return rows[0] || null;
}

export async function createInstance({ name, evolutionInstanceName }) {
  const finalName = evolutionInstanceName?.trim() || slugify(name);
  const existing = await getInstanceByName(finalName);
  if (existing) {
    throw Object.assign(new Error('Instance name already exists'), { status: 409 });
  }

  const evolutionResponse = await createEvolutionInstance(finalName);
  const qr = extractQrBase64(evolutionResponse);

  const result = await query(
    `INSERT INTO instances (name, evolution_instance_name, status, last_qr_base64)
     VALUES (?, ?, 'qr_pending', ?)`,
    [name || finalName, finalName, qr]
  );

  await upsertBotConfig(result.insertId, {
    system_prompt: 'Sos un asistente de WhatsApp útil, claro y conciso. Respondé en el idioma del usuario.',
    is_active: false,
    temperature: 0.7,
  });

  const instance = await getInstanceById(result.insertId);
  return { instance, qr, evolutionResponse };
}

export async function updateInstanceStatus(evolutionInstanceName, status, extra = {}) {
  const fields = ['status = ?'];
  const params = [status];

  if (extra.phoneNumber !== undefined) {
    fields.push('phone_number = ?');
    params.push(extra.phoneNumber);
  }
  if (extra.lastQrBase64 !== undefined) {
    fields.push('last_qr_base64 = ?');
    params.push(extra.lastQrBase64);
  }

  params.push(evolutionInstanceName);
  await query(
    `UPDATE instances SET ${fields.join(', ')} WHERE evolution_instance_name = ?`,
    params
  );

  return getInstanceByName(evolutionInstanceName);
}

export async function removeInstance(id) {
  const instance = await getInstanceById(id);
  if (!instance) return null;

  try {
    await deleteEvolutionInstance(instance.evolution_instance_name);
  } catch (err) {
    console.warn('Could not delete Evolution instance:', err.message);
  }

  await query('DELETE FROM instances WHERE id = ?', [id]);
  return instance;
}

function mapEvolutionState(rawState) {
  const state = String(rawState || '')
    .toLowerCase()
    .trim();

  if (['open', 'connected', 'online'].includes(state)) return 'connected';
  if (['close', 'closed', 'disconnected', 'logout'].includes(state)) return 'disconnected';
  if (['connecting', 'qr', 'qrcode', 'refused'].includes(state)) return 'qr_pending';
  return null;
}

async function fetchQrWithRetries(room, attempts = 4, delayMs = 700) {
  let qr = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const qrPayload = await getInstanceQrCode(room);
      qr = extractQrBase64(qrPayload) || extractQrBase64(qrPayload?.qrcode);
      if (qr) return qr;
    } catch (err) {
      console.warn(`QR fetch attempt ${attempt + 1}:`, err.message);
    }
    if (attempt < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return qr;
}

/**
 * Put Evolution into connect/QR mode and persist the code for the UI.
 */
async function requestPairingQr(room) {
  await updateInstanceStatus(room, 'qr_pending', {
    phoneNumber: null,
    lastQrBase64: null,
  });

  const qr = await fetchQrWithRetries(room);
  return updateInstanceStatus(room, qr ? 'qr_pending' : 'disconnected', {
    phoneNumber: null,
    lastQrBase64: qr,
  });
}

export async function syncInstanceConnection(id) {
  const instance = await getInstanceById(id);
  if (!instance) return null;

  const room = instance.evolution_instance_name;

  // Ensure Evolution posts CONNECTION_UPDATE to this gateway (not localhost).
  try {
    await setInstanceWebhook(room);
  } catch (err) {
    console.warn('Could not refresh Evolution webhook:', err.message);
  }

  const connection = await getConnectionState(room);
  const rawState =
    connection?.instance?.state ||
    connection?.state ||
    connection?.status ||
    connection?.connection ||
    null;
  const mapped = mapEvolutionState(rawState);

  if (mapped === 'connected') {
    const phone =
      connection?.instance?.ownerJid?.split('@')[0] ||
      connection?.ownerJid?.split('@')[0] ||
      connection?.wuid?.split('@')[0] ||
      instance.phone_number ||
      null;

    return updateInstanceStatus(room, 'connected', {
      phoneNumber: phone,
      lastQrBase64: null,
    });
  }

  if (mapped === 'disconnected') {
    // Closed session: automatically ask Evolution for a new QR instead of
    // leaving the UI stuck on "Esperando QR…".
    return requestPairingQr(room);
  }

  // Still pending: try to refresh QR for the UI.
  try {
    const qrPayload = await getInstanceQrCode(room);
    const qr = extractQrBase64(qrPayload) || extractQrBase64(qrPayload?.qrcode) || instance.last_qr_base64;
    return updateInstanceStatus(room, 'qr_pending', { lastQrBase64: qr });
  } catch {
    return updateInstanceStatus(room, instance.status || 'qr_pending');
  }
}

/**
 * Logout WhatsApp session and request a fresh QR for re-pairing.
 */
export async function reconnectInstance(id) {
  const instance = await getInstanceById(id);
  if (!instance) return null;

  const room = instance.evolution_instance_name;

  try {
    await setInstanceWebhook(room);
  } catch (err) {
    console.warn('Could not refresh Evolution webhook before reconnect:', err.message);
  }

  try {
    await logoutEvolutionInstance(room);
  } catch (err) {
    // Already logged out / closed is fine — still try to fetch a new QR.
    console.warn('Evolution logout:', err.message);
  }

  // Give Baileys a moment to settle after logout before connect/QR.
  await new Promise((resolve) => setTimeout(resolve, 800));

  return requestPairingQr(room);
}

export async function addListEntry(table, instanceId, jid) {
  if (!['whitelist', 'blacklist'].includes(table)) {
    throw new Error('Invalid list table');
  }
  const normalized = normalizeJid(jid);
  await query(
    `INSERT INTO ${table} (instance_id, jid) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE jid = VALUES(jid)`,
    [instanceId, normalized]
  );
  return query(`SELECT * FROM ${table} WHERE instance_id = ? ORDER BY created_at DESC`, [
    instanceId,
  ]);
}

export async function removeListEntry(table, instanceId, entryId) {
  if (!['whitelist', 'blacklist'].includes(table)) {
    throw new Error('Invalid list table');
  }
  await query(`DELETE FROM ${table} WHERE id = ? AND instance_id = ?`, [entryId, instanceId]);
  return query(`SELECT * FROM ${table} WHERE instance_id = ? ORDER BY created_at DESC`, [
    instanceId,
  ]);
}

export async function getLists(instanceId) {
  const [whitelist, blacklist] = await Promise.all([
    query('SELECT * FROM whitelist WHERE instance_id = ? ORDER BY created_at DESC', [instanceId]),
    query('SELECT * FROM blacklist WHERE instance_id = ? ORDER BY created_at DESC', [instanceId]),
  ]);
  return { whitelist, blacklist };
}
