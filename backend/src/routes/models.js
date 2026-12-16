import { Router } from 'express';
import {
  SUGGESTED_MODELS,
  createModel,
  deleteModel,
  listModels,
  pingModel,
  updateModel,
} from '../services/llm.js';

const router = Router();

router.get('/suggestions', (_req, res) => {
  res.json({
    providers: [
      { id: 'gemini', label: 'Google Gemini' },
      { id: 'openai', label: 'OpenAI (GPT)' },
      { id: 'anthropic', label: 'Anthropic (Claude)' },
      { id: 'groq', label: 'Groq' },
    ],
    models: SUGGESTED_MODELS,
    // back-compat for older frontend shapes
    ...SUGGESTED_MODELS,
  });
});

router.get('/', async (req, res, next) => {
  try {
    const includeDisabled = req.query.includeDisabled !== 'false';
    res.json(await listModels({ includeDisabled }));
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const model = await createModel(req.body || {});
    res.status(201).json(model);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/ping', async (req, res, next) => {
  try {
    const result = await pingModel(req.params.id);
    if (!result) return res.status(404).json({ error: 'Model not found' });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const model = await updateModel(req.params.id, req.body || {});
    if (!model) return res.status(404).json({ error: 'Model not found' });
    res.json(model);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const model = await deleteModel(req.params.id);
    if (!model) return res.status(404).json({ error: 'Model not found' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
