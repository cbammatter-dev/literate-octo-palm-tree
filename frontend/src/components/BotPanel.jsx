import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import Slider from '@mui/material/Slider';
import Grid from '@mui/material/Grid';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { api } from '../api';
import ModelFormDialog, { EMPTY_MODEL_FORM } from './ModelFormDialog';

function StatCard({ label, value, color }) {
  return (
    <div className="kpi-card" style={{ height: '100%' }}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value" style={{ color: color || undefined, fontSize: 18, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {value}
      </div>
    </div>
  );
}

export default function BotPanel({ instance }) {
  const [config, setConfig] = useState(null);
  const [models, setModels] = useState([]);
  const [allModels, setAllModels] = useState([]);
  const [suggestions, setSuggestions] = useState({});
  const [diagnostics, setDiagnostics] = useState(null);
  const [whitelist, setWhitelist] = useState([]);
  const [blacklist, setBlacklist] = useState([]);
  const [whiteInput, setWhiteInput] = useState('');
  const [blackInput, setBlackInput] = useState('');
  const [modelForm, setModelForm] = useState(EMPTY_MODEL_FORM);
  const [editingModelId, setEditingModelId] = useState(null);
  const [showModelForm, setShowModelForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingModel, setSavingModel] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  async function load() {
    const [botConfig, lists, llmModels, diag, suggested] = await Promise.all([
      api.getBotConfig(instance.id),
      api.getLists(instance.id),
      api.listModels(),
      api.getBotDiagnostics(instance.id),
      api.modelSuggestions(),
    ]);
    setConfig(botConfig);
    setWhitelist(lists.whitelist || []);
    setBlacklist(lists.blacklist || []);
    setAllModels(llmModels);
    setModels(llmModels.filter((m) => Number(m.is_enabled)));
    setDiagnostics(diag);
    setSuggestions(suggested.models || suggested);
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [instance.id]);

  async function saveConfig(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setOk('');
    try {
      const updated = await api.updateBotConfig(instance.id, {
        system_prompt: config.system_prompt,
        is_active: Boolean(config.is_active),
        ignore_groups: Boolean(config.ignore_groups),
        temperature: Number(config.temperature),
        llm_model_id: config.llm_model_id ? Number(config.llm_model_id) : null,
        max_history: Number(config.max_history),
      });
      setConfig(updated);
      setDiagnostics(await api.getBotDiagnostics(instance.id));
      setOk('Configuración guardada.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function openCreateModel() {
    setEditingModelId(null);
    setModelForm(EMPTY_MODEL_FORM);
    setShowModelForm(true);
    setError('');
    setOk('');
  }

  function openEditSelectedModel() {
    const selected = allModels.find((m) => Number(m.id) === Number(config.llm_model_id));
    if (!selected) {
      openCreateModel();
      return;
    }
    setEditingModelId(selected.id);
    setModelForm({
      name: selected.name,
      provider: selected.provider,
      model_id: selected.model_id,
      api_key: '',
      is_enabled: Boolean(Number(selected.is_enabled)),
    });
    setShowModelForm(true);
    setError('');
    setOk('');
  }

  async function saveModel(form) {
    setSavingModel(true);
    setError('');
    setOk('');
    try {
      const payload = {
        name: form.name.trim() || `${form.provider}:${form.model_id}`,
        provider: form.provider,
        model_id: form.model_id.trim(),
        is_enabled: Boolean(form.is_enabled),
      };
      if (form.api_key.trim()) payload.api_key = form.api_key.trim();

      let saved;
      if (editingModelId) {
        if (!payload.api_key) delete payload.api_key;
        saved = await api.updateModel(editingModelId, payload);
        setOk('Modelo actualizado.');
      } else {
        if (!payload.api_key) throw new Error('La API key es obligatoria.');
        saved = await api.createModel(payload);
        setOk('Modelo creado y asignado.');
      }

      await load();
      const nextConfig = await api.updateBotConfig(instance.id, {
        ...config,
        llm_model_id: saved.id,
        is_active: Boolean(config.is_active),
      });
      setConfig(nextConfig);
      setDiagnostics(await api.getBotDiagnostics(instance.id));
      setShowModelForm(false);
      setEditingModelId(null);
      setModelForm(EMPTY_MODEL_FORM);
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setSavingModel(false);
    }
  }

  async function addWhite(e) {
    e.preventDefault();
    if (!whiteInput.trim()) return;
    setWhitelist(await api.addWhitelist(instance.id, whiteInput.trim()));
    setWhiteInput('');
  }

  async function addBlack(e) {
    e.preventDefault();
    if (!blackInput.trim()) return;
    setBlacklist(await api.addBlacklist(instance.id, blackInput.trim()));
    setBlackInput('');
  }

  if (!config) {
    return (
      <Stack spacing={2}>
        <Skeleton variant="rounded" height={72} />
        <Skeleton variant="rounded" height={320} />
      </Stack>
    );
  }

  const active = Boolean(Number(config.is_active));
  const ignoreGroups = Boolean(Number(config.ignore_groups));
  const selectedModel = allModels.find((m) => Number(m.id) === Number(config.llm_model_id));

  return (
    <Stack spacing={2.5}>
      {diagnostics && (
        <Alert
          severity={diagnostics.ready ? 'success' : 'warning'}
          action={
            <Button component={RouterLink} to={`/instances/${instance.id}/activity`} color="inherit" size="small">
              Ver registro
            </Button>
          }
        >
          <Typography fontWeight={700}>
            {diagnostics.ready ? 'Listo para responder' : 'El bot todavía no responde'}
          </Typography>
          <Typography variant="body2">{diagnostics.summary}</Typography>
        </Alert>
      )}

      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard
            label="Estado"
            value={active ? 'Activo' : 'Apagado'}
            color={active ? '#137333' : '#b06000'}
          />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Modelo" value={selectedModel?.name || 'Sin asignar'} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Entrantes 24h" value={diagnostics?.stats?.incoming_24h ?? '—'} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Respuestas 24h" value={diagnostics?.stats?.replies_24h ?? '—'} />
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Paper component="form" onSubmit={saveConfig} sx={{ p: 2.5 }}>
            <Stack spacing={2.5}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2}>
                <Box>
                  <Typography variant="h2">Chatbot</Typography>
                  <Typography color="text.secondary" variant="body2">
                    Activá, elegí modelo y definí el prompt.
                  </Typography>
                </Box>
                <FormControlLabel
                  control={
                    <Switch
                      checked={active}
                      onChange={(e) => setConfig({ ...config, is_active: e.target.checked })}
                      color="primary"
                    />
                  }
                  label={active ? 'ON' : 'OFF'}
                />
              </Stack>

              <FormControlLabel
                control={
                  <Switch
                    checked={ignoreGroups}
                    onChange={(e) => setConfig({ ...config, ignore_groups: e.target.checked })}
                    color="primary"
                  />
                }
                label="Desactivar bot en grupos"
              />
              {ignoreGroups && (
                <Alert severity="info">
                  El bot no responderá mensajes de grupos de WhatsApp. Los chats 1:1 siguen activos.
                </Alert>
              )}

              {!active && (
                <Alert severity="info">El bot está apagado: no responderá hasta que lo actives y guardes.</Alert>
              )}

              <TextField
                select
                label="Modelo LLM"
                value={config.llm_model_id || ''}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    llm_model_id: e.target.value ? Number(e.target.value) : null,
                  })
                }
                required={active}
                helperText={
                  models.length === 0 ? 'Todavía no hay modelos habilitados. Creá uno.' : undefined
                }
              >
                <MenuItem value="">
                  <em>Elegir modelo</em>
                </MenuItem>
                {models.map((model) => (
                  <MenuItem key={model.id} value={model.id}>
                    {model.name} ({model.provider}:{model.model_id})
                  </MenuItem>
                ))}
              </TextField>

              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button size="small" startIcon={<AddIcon />} onClick={openCreateModel}>
                  Nuevo
                </Button>
                <Button size="small" startIcon={<EditIcon />} onClick={openEditSelectedModel}>
                  Editar key
                </Button>
                <Button size="small" component={RouterLink} to="/models">
                  Ver todos
                </Button>
              </Stack>

              <TextField
                label="System prompt"
                helperText="Instrucciones centrales del bot: tono, reglas y qué debe o no debe hacer."
                multiline
                minRows={14}
                maxRows={28}
                value={config.system_prompt || ''}
                onChange={(e) => setConfig({ ...config, system_prompt: e.target.value })}
                sx={{
                  '& .MuiInputBase-root': {
                    alignItems: 'flex-start',
                    minHeight: { xs: 280, md: 360 },
                  },
                  '& textarea': {
                    fontSize: '0.95rem',
                    lineHeight: 1.55,
                  },
                }}
              />

              <Box>
                <Typography variant="body2" gutterBottom>
                  Temperatura: {Number(config.temperature).toFixed(1)}
                </Typography>
                <Slider
                  value={Number(config.temperature)}
                  min={0}
                  max={2}
                  step={0.1}
                  onChange={(_, v) => setConfig({ ...config, temperature: v })}
                  valueLabelDisplay="auto"
                />
              </Box>

              <Box>
                <Typography variant="body2" gutterBottom>
                  Historial máx.: {config.max_history}
                </Typography>
                <Slider
                  value={Number(config.max_history)}
                  min={1}
                  max={50}
                  step={1}
                  onChange={(_, v) => setConfig({ ...config, max_history: v })}
                  valueLabelDisplay="auto"
                />
              </Box>

              <Stack direction="row" spacing={1} alignItems="center">
                <Button type="submit" variant="contained" disabled={saving}>
                  {saving ? 'Guardando…' : 'Guardar'}
                </Button>
                {ok && (
                  <Typography color="success.main" variant="body2">
                    {ok}
                  </Typography>
                )}
              </Stack>
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <Stack spacing={2}>
            {diagnostics && (
              <Paper sx={{ p: 2 }}>
                <Typography variant="h2" mb={1}>
                  Checklist
                </Typography>
                <List dense disablePadding>
                  {diagnostics.checks.map((check) => (
                    <ListItem key={check.id} alignItems="flex-start" sx={{ px: 0 }}>
                      <ListItemIcon sx={{ minWidth: 36, mt: 0.5 }}>
                        {check.ok ? (
                          <CheckCircleIcon color="success" fontSize="small" />
                        ) : (
                          <ErrorIcon color="error" fontSize="small" />
                        )}
                      </ListItemIcon>
                      <ListItemText
                        primary={check.label}
                        secondary={check.hint || null}
                        primaryTypographyProps={{ fontWeight: 600, variant: 'body2' }}
                        secondaryTypographyProps={{ variant: 'caption' }}
                      />
                    </ListItem>
                  ))}
                </List>
              </Paper>
            )}

            <Paper sx={{ p: 2 }}>
              <Typography variant="h2">Whitelist</Typography>
              <Typography color="text.secondary" variant="caption" display="block" mb={1.5}>
                Vacía = responde a todos (salvo blacklist)
              </Typography>
              <Stack component="form" onSubmit={addWhite} direction="row" spacing={1} mb={1}>
                <TextField
                  size="small"
                  value={whiteInput}
                  onChange={(e) => setWhiteInput(e.target.value)}
                  placeholder="54911…"
                />
                <Button type="submit" variant="outlined">
                  Agregar
                </Button>
              </Stack>
              <Stack spacing={0.5}>
                {whitelist.map((row) => (
                  <Stack
                    key={row.id}
                    direction="row"
                    alignItems="center"
                    justifyContent="space-between"
                  >
                    <Chip size="small" label={row.jid} variant="outlined" sx={{ maxWidth: '85%' }} />
                    <IconButton
                      size="small"
                      onClick={() => api.removeWhitelist(instance.id, row.id).then(setWhitelist)}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                ))}
              </Stack>
            </Paper>

            <Paper sx={{ p: 2 }}>
              <Typography variant="h2">Blacklist</Typography>
              <Typography color="text.secondary" variant="caption" display="block" mb={1.5}>
                Bloqueados: el bot no responde
              </Typography>
              <Stack component="form" onSubmit={addBlack} direction="row" spacing={1} mb={1}>
                <TextField
                  size="small"
                  value={blackInput}
                  onChange={(e) => setBlackInput(e.target.value)}
                  placeholder="54911…"
                />
                <Button type="submit" variant="outlined">
                  Agregar
                </Button>
              </Stack>
              <Stack spacing={0.5}>
                {blacklist.map((row) => (
                  <Stack
                    key={row.id}
                    direction="row"
                    alignItems="center"
                    justifyContent="space-between"
                  >
                    <Chip size="small" label={row.jid} variant="outlined" sx={{ maxWidth: '85%' }} />
                    <IconButton
                      size="small"
                      onClick={() => api.removeBlacklist(instance.id, row.id).then(setBlacklist)}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                ))}
              </Stack>
            </Paper>
          </Stack>
        </Grid>
      </Grid>

      <ModelFormDialog
        open={showModelForm}
        onClose={() => {
          setShowModelForm(false);
          setEditingModelId(null);
        }}
        onSubmit={saveModel}
        initial={modelForm}
        editing={Boolean(editingModelId)}
        suggestions={suggestions}
        saving={savingModel}
      />
    </Stack>
  );
}
