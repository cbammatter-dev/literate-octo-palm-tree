import { GoogleGenerativeAI } from '@google/generative-ai';
import { query } from '../db/pool.js';

export const PROVIDERS = ['gemini', 'openai', 'anthropic', 'groq'];
const PROVIDER_SET = new Set(PROVIDERS);

export const PROVIDER_LABELS = {
  gemini: 'Google Gemini',
  openai: 'OpenAI (GPT)',
  anthropic: 'Anthropic (Claude)',
  groq: 'Groq',
};

export const SUGGESTED_MODELS = {
  gemini: ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash'],
  openai: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini', 'o3-mini', 'o4-mini'],
  anthropic: [
    'claude-sonnet-4-20250514',
    'claude-opus-4-20250514',
    'claude-3-5-haiku-latest',
    'claude-3-5-sonnet-latest',
  ],
  groq: [
    // Verified working on standard Groq API keys (2026-09).
    // Llama 3.1/3.3 often require Enterprise — omit from defaults.
    'openai/gpt-oss-20b',
    'openai/gpt-oss-120b',
    'qwen/qwen3.6-27b',
    'qwen/qwen3.8-27b',
  ],
};

function maskApiKey(apiKey) {
  if (!apiKey) return '';
  const value = String(apiKey);
  if (value.length <= 8) return '••••';
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

export function publicModel(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    provider: row.provider,
    provider_label: PROVIDER_LABELS[row.provider] || row.provider,
    model_id: row.model_id,
    is_enabled: row.is_enabled,
    api_key_masked: maskApiKey(row.api_key),
    has_api_key: Boolean(row.api_key),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function listModels({ includeDisabled = true } = {}) {
  const rows = includeDisabled
    ? await query('SELECT * FROM llm_models ORDER BY provider, name')
    : await query('SELECT * FROM llm_models WHERE is_enabled = 1 ORDER BY provider, name');
  return rows.map(publicModel);
}

export async function getModelById(id) {
  const rows = await query('SELECT * FROM llm_models WHERE id = ?', [id]);
  return rows[0] || null;
}

function assertProvider(provider) {
  if (!PROVIDER_SET.has(provider)) {
    throw Object.assign(
      new Error(`provider must be one of: ${PROVIDERS.join(', ')}`),
      { status: 400 }
    );
  }
}

export async function createModel(payload) {
  const name = String(payload.name || '').trim();
  const provider = String(payload.provider || '').trim().toLowerCase();
  const modelId = String(payload.model_id || '').trim();
  const apiKey = String(payload.api_key || '').trim();
  const isEnabled = payload.is_enabled === undefined ? 1 : payload.is_enabled ? 1 : 0;

  if (!name || !provider || !modelId || !apiKey) {
    throw Object.assign(new Error('name, provider, model_id and api_key are required'), {
      status: 400,
    });
  }
  assertProvider(provider);

  const result = await query(
    `INSERT INTO llm_models (name, provider, model_id, api_key, is_enabled)
     VALUES (?, ?, ?, ?, ?)`,
    [name, provider, modelId, apiKey, isEnabled]
  );

  return publicModel(await getModelById(result.insertId));
}

export async function updateModel(id, payload) {
  const existing = await getModelById(id);
  if (!existing) return null;

  const name = payload.name !== undefined ? String(payload.name).trim() : existing.name;
  const provider =
    payload.provider !== undefined
      ? String(payload.provider).trim().toLowerCase()
      : existing.provider;
  const modelId =
    payload.model_id !== undefined ? String(payload.model_id).trim() : existing.model_id;
  const apiKey =
    payload.api_key !== undefined && String(payload.api_key).trim()
      ? String(payload.api_key).trim()
      : existing.api_key;
  const isEnabled =
    payload.is_enabled !== undefined ? (payload.is_enabled ? 1 : 0) : existing.is_enabled;

  if (!name || !provider || !modelId || !apiKey) {
    throw Object.assign(new Error('name, provider, model_id and api_key are required'), {
      status: 400,
    });
  }
  assertProvider(provider);

  await query(
    `UPDATE llm_models
     SET name = ?, provider = ?, model_id = ?, api_key = ?, is_enabled = ?
     WHERE id = ?`,
    [name, provider, modelId, apiKey, isEnabled, id]
  );

  return publicModel(await getModelById(id));
}

export async function deleteModel(id) {
  const existing = await getModelById(id);
  if (!existing) return null;
  await query('DELETE FROM llm_models WHERE id = ?', [id]);
  return publicModel(existing);
}

/** Short live call to verify the stored API key + model_id still work. */
export async function pingModel(id) {
  const llmModel = await getModelById(id);
  if (!llmModel) return null;

  const started = Date.now();
  const reply = await generateReply({
    llmModel,
    systemPrompt: 'Sos un chequeo de salud. Respondé exactamente: OK',
    userPrompt: 'ping',
    temperature: 0,
  });

  return {
    ok: true,
    model: publicModel(llmModel),
    reply: String(reply || '').slice(0, 200),
    latency_ms: Date.now() - started,
  };
}

async function generateWithGemini({ apiKey, modelId, systemPrompt, userPrompt, temperature }) {
  const client = new GoogleGenerativeAI(apiKey);
  const model = client.getGenerativeModel({
    model: modelId,
    systemInstruction: systemPrompt,
    generationConfig: {
      temperature: Number(temperature ?? 0.7),
    },
  });
  const result = await model.generateContent(userPrompt);
  return result.response.text()?.trim() || '';
}

async function generateOpenAiCompatible({
  url,
  apiKey,
  modelId,
  systemPrompt,
  userPrompt,
  temperature,
  providerLabel,
}) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: modelId,
      temperature: Number(temperature ?? 0.7),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      data?.error?.message || data?.message || `${providerLabel} API error ${response.status}`;
    throw new Error(message);
  }

  return data?.choices?.[0]?.message?.content?.trim() || '';
}

async function generateWithAnthropic({ apiKey, modelId, systemPrompt, userPrompt, temperature }) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: modelId,
      max_tokens: 2048,
      temperature: Number(temperature ?? 0.7),
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      data?.error?.message || data?.message || `Anthropic API error ${response.status}`;
    throw new Error(message);
  }

  const parts = Array.isArray(data?.content) ? data.content : [];
  return parts
    .filter((part) => part?.type === 'text')
    .map((part) => part.text)
    .join('\n')
    .trim();
}

export async function generateReply({
  llmModel,
  systemPrompt,
  userPrompt,
  temperature,
}) {
  if (!llmModel?.api_key || !llmModel?.model_id || !llmModel?.provider) {
    throw new Error('LLM model is not configured');
  }
  if (!llmModel.is_enabled) {
    throw new Error('Selected LLM model is disabled');
  }

  const common = {
    apiKey: llmModel.api_key,
    modelId: llmModel.model_id,
    systemPrompt,
    userPrompt,
    temperature,
  };

  if (llmModel.provider === 'gemini') {
    return generateWithGemini(common);
  }

  if (llmModel.provider === 'openai') {
    return generateOpenAiCompatible({
      ...common,
      url: 'https://api.openai.com/v1/chat/completions',
      providerLabel: 'OpenAI',
    });
  }

  if (llmModel.provider === 'anthropic') {
    return generateWithAnthropic(common);
  }

  if (llmModel.provider === 'groq') {
    return generateOpenAiCompatible({
      ...common,
      url: 'https://api.groq.com/openai/v1/chat/completions',
      providerLabel: 'Groq',
    });
  }

  throw new Error(`Unsupported provider: ${llmModel.provider}`);
}
