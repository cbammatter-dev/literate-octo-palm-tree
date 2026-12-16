import { config } from '../config.js';
import { query } from '../db/pool.js';
import { getConversationHistory, sendMessage } from './messages.js';
import { normalizeJid } from './evolution.js';
import { generateReply, getModelById, publicModel } from './llm.js';
import { getBotEventStats, listBotEvents, logBotEvent } from './botEvents.js';

export async function getBotConfig(instanceId) {
  const rows = await query(
    `SELECT bc.*,
            lm.name AS llm_model_name,
            lm.provider AS llm_provider,
            lm.model_id AS llm_model_slug,
            lm.is_enabled AS llm_is_enabled
     FROM bot_config bc
     LEFT JOIN llm_models lm ON lm.id = bc.llm_model_id
     WHERE bc.instance_id = ?`,
    [instanceId]
  );
  const row = rows[0];
  if (!row) return null;

  return {
    ...row,
    llm_model: row.llm_model_id
      ? {
          id: row.llm_model_id,
          name: row.llm_model_name,
          provider: row.llm_provider,
          model_id: row.llm_model_slug,
          is_enabled: row.llm_is_enabled,
        }
      : null,
  };
}

export async function upsertBotConfig(instanceId, payload) {
  const existing = await getBotConfig(instanceId);
  const systemPrompt =
    payload.system_prompt ??
    existing?.system_prompt ??
    'Sos un asistente de WhatsApp útil, claro y conciso.';
  const isActive = payload.is_active ?? existing?.is_active ?? 0;
  const ignoreGroups = payload.ignore_groups ?? existing?.ignore_groups ?? 0;
  const temperature = payload.temperature ?? existing?.temperature ?? 0.7;
  const maxHistory = payload.max_history ?? existing?.max_history ?? 20;

  let llmModelId =
    payload.llm_model_id !== undefined ? payload.llm_model_id : existing?.llm_model_id ?? null;
  if (llmModelId === '' || llmModelId === undefined) llmModelId = null;
  if (llmModelId !== null) llmModelId = Number(llmModelId);

  let modelLabel = payload.model ?? existing?.model ?? 'gemini-2.0-flash';
  if (llmModelId) {
    const llm = await getModelById(llmModelId);
    if (!llm) {
      throw Object.assign(new Error('Selected LLM model does not exist'), { status: 400 });
    }
    modelLabel = `${llm.provider}:${llm.model_id}`;
  }

  if (existing) {
    await query(
      `UPDATE bot_config
       SET system_prompt = ?, is_active = ?, ignore_groups = ?, temperature = ?, model = ?, llm_model_id = ?, max_history = ?
       WHERE instance_id = ?`,
      [
        systemPrompt,
        isActive ? 1 : 0,
        ignoreGroups ? 1 : 0,
        temperature,
        modelLabel,
        llmModelId,
        maxHistory,
        instanceId,
      ]
    );
  } else {
    await query(
      `INSERT INTO bot_config (instance_id, system_prompt, is_active, ignore_groups, temperature, model, llm_model_id, max_history)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        instanceId,
        systemPrompt,
        isActive ? 1 : 0,
        ignoreGroups ? 1 : 0,
        temperature,
        modelLabel,
        llmModelId,
        maxHistory,
      ]
    );
  }

  return getBotConfig(instanceId);
}

export async function isJidAllowed(instanceId, remoteJid) {
  const jid = normalizeJid(remoteJid);
  const number = jid.split('@')[0];

  const black = await query(
    `SELECT id FROM blacklist
     WHERE instance_id = ? AND (jid = ? OR jid = ? OR jid = ?)`,
    [instanceId, jid, number, `${number}@s.whatsapp.net`]
  );
  if (black.length > 0) return { allowed: false, reason: 'blacklist' };

  const whiteCount = await query(
    'SELECT COUNT(*) AS total FROM whitelist WHERE instance_id = ?',
    [instanceId]
  );
  if (Number(whiteCount[0].total) === 0) return { allowed: true, reason: 'open' };

  const white = await query(
    `SELECT id FROM whitelist
     WHERE instance_id = ? AND (jid = ? OR jid = ? OR jid = ?)`,
    [instanceId, jid, number, `${number}@s.whatsapp.net`]
  );
  if (white.length > 0) return { allowed: true, reason: 'whitelist' };
  return { allowed: false, reason: 'not_in_whitelist' };
}

export async function isChatPaused(instanceId, remoteJid) {
  const jid = normalizeJid(remoteJid);
  const rows = await query(
    'SELECT id FROM paused_chats WHERE instance_id = ? AND remote_jid = ?',
    [instanceId, jid]
  );
  return rows.length > 0;
}

export async function pauseChat(instanceId, remoteJid, reason = 'human_takeover') {
  const jid = normalizeJid(remoteJid);
  await query(
    `INSERT INTO paused_chats (instance_id, remote_jid, reason)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE reason = VALUES(reason)`,
    [instanceId, jid, reason]
  );
}

export async function resumeChat(instanceId, remoteJid) {
  const jid = normalizeJid(remoteJid);
  await query('DELETE FROM paused_chats WHERE instance_id = ? AND remote_jid = ?', [
    instanceId,
    jid,
  ]);
}

export async function listPausedChats(instanceId) {
  return query(
    'SELECT * FROM paused_chats WHERE instance_id = ? ORDER BY created_at DESC',
    [instanceId]
  );
}

async function resolveLlmModel(botConfig) {
  if (botConfig.llm_model_id) {
    const model = await getModelById(botConfig.llm_model_id);
    if (model) return model;
  }

  if (config.geminiApiKey) {
    return {
      id: null,
      name: 'Gemini (env)',
      provider: 'gemini',
      model_id: botConfig.model?.includes(':')
        ? botConfig.model.split(':')[1]
        : botConfig.model || 'gemini-2.0-flash',
      api_key: config.geminiApiKey,
      is_enabled: 1,
    };
  }

  return null;
}

function logCtx(instance, remoteJid, io) {
  return {
    instanceId: instance.id,
    remoteJid,
    io,
    room: instance.evolution_instance_name,
  };
}

export async function handleIncomingForBot({
  instance,
  remoteJid,
  content,
  messageType,
  io,
  pushName = null,
}) {
  const base = logCtx(instance, remoteJid, io);

  if (!content || messageType !== 'text') {
    await logBotEvent({
      ...base,
      level: 'warn',
      eventType: 'bot_skipped_non_text',
      title: 'Bot no responde: mensaje no textual',
      detail: `messageType=${messageType || 'unknown'}; content vacío=${!content}`,
      payload: { messageType, contentPreview: content?.slice?.(0, 120) || null, pushName },
    });
    return null;
  }

  const botConfig = await getBotConfig(instance.id);
  if (!botConfig || !botConfig.is_active) {
    await logBotEvent({
      ...base,
      level: 'warn',
      eventType: 'bot_skipped_inactive',
      title: 'Bot no responde: está desactivado',
      detail: 'Activá "Bot activo en esta instancia" en Bot & listas y guardá.',
      payload: { is_active: botConfig?.is_active ?? 0 },
    });
    return null;
  }

  const jid = String(remoteJid || '');
  if (Number(botConfig.ignore_groups) && jid.endsWith('@g.us')) {
    await logBotEvent({
      ...base,
      level: 'info',
      eventType: 'bot_skipped_group',
      title: 'Bot no responde: grupos desactivados',
      detail: 'El bot está configurado para ignorar mensajes de grupos.',
      payload: { ignore_groups: 1, remoteJid: jid },
    });
    return null;
  }

  const access = await isJidAllowed(instance.id, remoteJid);
  if (!access.allowed) {
    await logBotEvent({
      ...base,
      level: 'warn',
      eventType: 'bot_skipped_filter',
      title:
        access.reason === 'blacklist'
          ? 'Bot no responde: número en blacklist'
          : 'Bot no responde: número fuera de whitelist',
      detail: `Filtro: ${access.reason}`,
      payload: { reason: access.reason },
    });
    return null;
  }

  const paused = await isChatPaused(instance.id, remoteJid);
  if (paused) {
    await logBotEvent({
      ...base,
      level: 'warn',
      eventType: 'bot_skipped_paused',
      title: 'Bot no responde: chat pausado (toma humana)',
      detail: 'Reanudá el chat desde Conversaciones si querés que el bot vuelva a contestar.',
    });
    return null;
  }

  const llmModel = await resolveLlmModel(botConfig);
  if (!llmModel) {
    await logBotEvent({
      ...base,
      level: 'error',
      eventType: 'bot_skipped_no_model',
      title: 'Bot no responde: sin modelo / API key',
      detail: 'Asigná un modelo LLM habilitado con API key en Bot & listas.',
      payload: { llm_model_id: botConfig.llm_model_id },
    });
    return null;
  }

  if (!Number(llmModel.is_enabled)) {
    await logBotEvent({
      ...base,
      level: 'error',
      eventType: 'bot_skipped_model_disabled',
      title: 'Bot no responde: modelo deshabilitado',
      detail: `${llmModel.name} (${llmModel.provider}:${llmModel.model_id})`,
    });
    return null;
  }

  await logBotEvent({
    ...base,
    level: 'info',
    eventType: 'bot_started',
    title: 'Bot procesando mensaje',
    detail: `Modelo ${llmModel.provider}:${llmModel.model_id}`,
    payload: {
      model: publicModel(llmModel),
      contentPreview: content.slice(0, 200),
      pushName,
    },
  });

  try {
    const history = await getConversationHistory(
      instance.id,
      remoteJid,
      botConfig.max_history || 20
    );

    const transcript = history
      .map((row) => `${row.direction === 'in' ? 'Usuario' : 'Asistente'}: ${row.content}`)
      .join('\n');

    const userPrompt = `Historial reciente de la conversación:
${transcript || '(sin historial)'}

Mensaje nuevo del usuario:
${content}

Respondé solo con el mensaje final para el usuario, sin prefijos.`;

    await logBotEvent({
      ...base,
      level: 'info',
      eventType: 'llm_request',
      title: 'Llamando al modelo LLM',
      detail: `${llmModel.provider}:${llmModel.model_id} · historial=${history.length}`,
      payload: {
        provider: llmModel.provider,
        model_id: llmModel.model_id,
        temperature: botConfig.temperature,
        history_count: history.length,
      },
    });

    const startedAt = Date.now();
    const reply = await generateReply({
      llmModel,
      systemPrompt: botConfig.system_prompt,
      userPrompt,
      temperature: botConfig.temperature,
    });
    const elapsedMs = Date.now() - startedAt;

    if (!reply) {
      await logBotEvent({
        ...base,
        level: 'error',
        eventType: 'llm_empty',
        title: 'LLM devolvió respuesta vacía',
        detail: `Después de ${elapsedMs}ms no hubo texto útil.`,
      });
      return null;
    }

    await logBotEvent({
      ...base,
      level: 'success',
      eventType: 'llm_success',
      title: 'LLM respondió',
      detail: `${elapsedMs}ms · ${reply.length} caracteres`,
      payload: { elapsedMs, replyPreview: reply.slice(0, 280) },
    });

    try {
      const { message } = await sendMessage(instance.evolution_instance_name, remoteJid, reply, {
        instanceId: instance.id,
        botReplied: true,
      });

      await logBotEvent({
        ...base,
        level: 'success',
        eventType: 'reply_sent',
        title: 'Respuesta enviada por WhatsApp',
        detail: reply.slice(0, 280),
        payload: {
          messageId: message?.id || null,
          evolutionMessageId: message?.evolution_message_id || null,
        },
      });

      if (message && io) {
        io.to(instance.evolution_instance_name).emit('message', message);
      }

      return message;
    } catch (sendErr) {
      await logBotEvent({
        ...base,
        level: 'error',
        eventType: 'reply_send_failed',
        title: 'Falló el envío de la respuesta a WhatsApp',
        detail: sendErr.message,
        payload: { stack: sendErr.stack?.split('\n').slice(0, 6) },
      });
      throw sendErr;
    }
  } catch (err) {
    await logBotEvent({
      ...base,
      level: 'error',
      eventType: 'bot_failed',
      title: 'Error al generar/enviar respuesta del bot',
      detail: err.message,
      payload: {
        name: err.name,
        stack: err.stack?.split('\n').slice(0, 8),
      },
    });
    throw err;
  }
}

export async function getBotDiagnostics(instance) {
  const botConfig = await getBotConfig(instance.id);
  const checks = [];

  const connected = instance.status === 'connected';
  checks.push({
    id: 'connection',
    ok: connected,
    label: connected ? 'WhatsApp conectado' : `WhatsApp en estado "${instance.status}"`,
    hint: connected
      ? null
      : 'Andá a Vinculación y sincronizá/escaneá el QR antes de esperar respuestas.',
  });

  const active = Boolean(Number(botConfig?.is_active));
  checks.push({
    id: 'bot_active',
    ok: active,
    label: active ? 'Bot activo' : 'Bot desactivado',
    hint: active ? null : 'Activá "Bot activo en esta instancia" y guardá la configuración.',
  });

  let model = null;
  if (botConfig?.llm_model_id) {
    model = await getModelById(botConfig.llm_model_id);
  }

  const hasModel = Boolean(model);
  checks.push({
    id: 'model_selected',
    ok: hasModel,
    label: hasModel
      ? `Modelo: ${model.name} (${model.provider}:${model.model_id})`
      : 'Sin modelo LLM asignado',
    hint: hasModel ? null : 'Elegí un modelo en Bot & listas o crealo en Modelos LLM.',
  });

  const modelEnabled = hasModel ? Boolean(Number(model.is_enabled)) : false;
  checks.push({
    id: 'model_enabled',
    ok: !hasModel || modelEnabled,
    label: !hasModel
      ? 'Modelo habilitado: n/a'
      : modelEnabled
        ? 'Modelo habilitado'
        : 'Modelo deshabilitado',
    hint: hasModel && !modelEnabled ? 'Habilitá el modelo en Modelos LLM.' : null,
  });

  const hasKey = hasModel ? Boolean(model.api_key) : false;
  checks.push({
    id: 'api_key',
    ok: !hasModel || hasKey,
    label: !hasModel ? 'API key: n/a' : hasKey ? 'API key presente' : 'API key faltante',
    hint: hasModel && !hasKey ? 'Editá el modelo y cargá una API key válida.' : null,
  });

  const stats = await getBotEventStats(instance.id);
  const recentErrors = await listBotEvents(instance.id, { limit: 5, level: 'error' });
  const lastIncomingRows = await query(
    `SELECT id, title, detail, remote_jid, created_at
     FROM bot_events
     WHERE instance_id = ? AND event_type = 'message_received'
     ORDER BY created_at DESC, id DESC
     LIMIT 1`,
    [instance.id]
  );

  const blocking = checks.filter((c) => !c.ok);
  let summary = 'Todo listo: el bot debería responder mensajes de texto entrantes.';
  if (blocking.length) {
    summary = `El bot no va a responder: ${blocking.map((c) => c.label).join(' · ')}`;
  } else if (stats.errors_24h > 0) {
    summary = `Config OK, pero hubo ${stats.errors_24h} error(es) en las últimas 24h. Revisá el registro.`;
  } else if (!stats.incoming_24h) {
    summary = 'Config OK. Todavía no llegó ningún mensaje entrante en las últimas 24h.';
  }

  return {
    summary,
    ready: blocking.length === 0,
    checks,
    stats,
    last_incoming: lastIncomingRows[0] || null,
    recent_errors: recentErrors,
    bot_config: botConfig
      ? {
          is_active: Boolean(Number(botConfig.is_active)),
          ignore_groups: Boolean(Number(botConfig.ignore_groups)),
          llm_model_id: botConfig.llm_model_id,
          llm_model: botConfig.llm_model,
          temperature: botConfig.temperature,
          max_history: botConfig.max_history,
        }
      : null,
  };
}

export { publicModel };
