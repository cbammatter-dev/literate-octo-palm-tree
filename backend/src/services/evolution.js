import { config } from '../config.js';

async function evolutionFetch(pathname, options = {}) {
  if (!config.evolutionApiUrl || !config.evolutionApiKey) {
    throw new Error('Evolution API is not configured');
  }

  const url = `${config.evolutionApiUrl}${pathname}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      apikey: config.evolutionApiKey,
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    const message =
      data?.response?.message ||
      data?.message ||
      data?.error ||
      text ||
      `Evolution API error ${response.status}`;
    const error = new Error(typeof message === 'string' ? message : JSON.stringify(message));
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export async function createEvolutionInstance(instanceName) {
  const webhookUrl = `${config.webhookBaseUrl}/api/webhooks/evolution/${encodeURIComponent(instanceName)}`;

  return evolutionFetch('/instance/create', {
    method: 'POST',
    body: JSON.stringify({
      instanceName,
      qrcode: true,
      integration: 'WHATSAPP-BAILEYS',
      webhook: {
        enabled: true,
        url: webhookUrl,
        byEvents: false,
        base64: true,
        events: ['QRCODE_UPDATED', 'CONNECTION_UPDATE', 'MESSAGES_UPSERT'],
      },
    }),
  });
}

export async function sendTextMessage(instanceName, number, text) {
  return evolutionFetch(`/message/sendText/${encodeURIComponent(instanceName)}`, {
    method: 'POST',
    body: JSON.stringify({
      number,
      text,
    }),
  });
}

export async function deleteEvolutionInstance(instanceName) {
  return evolutionFetch(`/instance/delete/${encodeURIComponent(instanceName)}`, {
    method: 'DELETE',
  });
}

export async function logoutEvolutionInstance(instanceName) {
  return evolutionFetch(`/instance/logout/${encodeURIComponent(instanceName)}`, {
    method: 'DELETE',
  });
}

export async function getConnectionState(instanceName) {
  return evolutionFetch(`/instance/connectionState/${encodeURIComponent(instanceName)}`, {
    method: 'GET',
  });
}

export async function setInstanceWebhook(instanceName) {
  const webhookUrl = `${config.webhookBaseUrl}/api/webhooks/evolution/${encodeURIComponent(instanceName)}`;

  return evolutionFetch(`/webhook/set/${encodeURIComponent(instanceName)}`, {
    method: 'POST',
    body: JSON.stringify({
      webhook: {
        enabled: true,
        url: webhookUrl,
        byEvents: false,
        base64: true,
        events: ['QRCODE_UPDATED', 'CONNECTION_UPDATE', 'MESSAGES_UPSERT'],
      },
    }),
  });
}

export async function getInstanceQrCode(instanceName) {
  return evolutionFetch(`/instance/connect/${encodeURIComponent(instanceName)}`, {
    method: 'GET',
  });
}

export function extractQrBase64(payload) {
  if (!payload) return null;

  const candidates = [
    payload?.qrcode?.base64,
    payload?.base64,
    payload?.qrcode?.base64,
    payload?.instance?.qrcode?.base64,
  ];

  for (const value of candidates) {
    if (typeof value === 'string' && value.length > 0) {
      return value.startsWith('data:') ? value : `data:image/png;base64,${value}`;
    }
  }

  return null;
}

export function jidToNumber(jid) {
  if (!jid) return '';
  return String(jid).split('@')[0];
}

export function normalizeJid(input) {
  if (!input) return '';
  const value = String(input).trim();
  if (value.includes('@')) return value;
  return `${value.replace(/\D/g, '')}@s.whatsapp.net`;
}
