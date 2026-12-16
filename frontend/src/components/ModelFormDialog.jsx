import { useEffect, useMemo, useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import Stack from '@mui/material/Stack';
import Autocomplete from '@mui/material/Autocomplete';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

export const PROVIDER_OPTIONS = [
  { id: 'gemini', label: 'Google Gemini', placeholder: 'AIza...' },
  { id: 'openai', label: 'OpenAI (GPT)', placeholder: 'sk-...' },
  { id: 'anthropic', label: 'Anthropic (Claude)', placeholder: 'sk-ant...' },
  { id: 'groq', label: 'Groq', placeholder: 'gsk_...' },
];

export const EMPTY_MODEL_FORM = {
  name: '',
  provider: 'openai',
  model_id: 'gpt-4o-mini',
  api_key: '',
  is_enabled: true,
};

export default function ModelFormDialog({
  open,
  onClose,
  onSubmit,
  initial = EMPTY_MODEL_FORM,
  editing = false,
  suggestions = {},
  saving = false,
}) {
  const [form, setForm] = useState(EMPTY_MODEL_FORM);
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));

  useEffect(() => {
    if (open) setForm({ ...EMPTY_MODEL_FORM, ...initial });
  }, [open, initial]);

  const suggested = useMemo(() => suggestions[form.provider] || [], [suggestions, form.provider]);
  const keyPlaceholder =
    PROVIDER_OPTIONS.find((p) => p.id === form.provider)?.placeholder || 'API key';

  function onProviderChange(provider) {
    const first = (suggestions[provider] || [])[0] || '';
    const label = PROVIDER_OPTIONS.find((p) => p.id === provider)?.label || provider;
    setForm((prev) => ({
      ...prev,
      provider,
      model_id: first || prev.model_id,
      name: prev.name || label,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    await onSubmit(form);
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <form onSubmit={handleSubmit}>
        <DialogTitle>{editing ? 'Editar modelo' : 'Nuevo modelo'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Nombre"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Ej: GPT-4o producción"
              required
            />
            <TextField
              select
              label="Provider"
              value={form.provider}
              onChange={(e) => onProviderChange(e.target.value)}
            >
              {PROVIDER_OPTIONS.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.label}
                </MenuItem>
              ))}
            </TextField>
            <Autocomplete
              freeSolo
              options={suggested}
              value={form.model_id}
              onChange={(_, value) => setForm({ ...form, model_id: value || '' })}
              onInputChange={(_, value) => setForm({ ...form, model_id: value })}
              renderInput={(params) => (
                <TextField {...params} label="Model ID" required placeholder="gpt-4o-mini / claude-..." />
              )}
            />
            <TextField
              type="password"
              label={editing ? 'API key (vacío = no cambiar)' : 'API key'}
              value={form.api_key}
              onChange={(e) => setForm({ ...form, api_key: e.target.value })}
              placeholder={editing ? '••••••••' : keyPlaceholder}
              required={!editing}
              autoComplete="off"
            />
            <FormControlLabel
              control={
                <Switch
                  checked={Boolean(form.is_enabled)}
                  onChange={(e) => setForm({ ...form, is_enabled: e.target.checked })}
                  color="primary"
                />
              }
              label="Habilitado"
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit">
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? 'Guardando…' : editing ? 'Guardar' : 'Crear'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
