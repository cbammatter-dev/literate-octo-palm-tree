import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import Skeleton from '@mui/material/Skeleton';
import Box from '@mui/material/Box';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Avatar from '@mui/material/Avatar';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemAvatar from '@mui/material/ListItemAvatar';
import ListItemText from '@mui/material/ListItemText';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import SettingsIcon from '@mui/icons-material/Settings';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import { api } from '../api';
import { joinInstanceRoom } from '../socket';
import PageHeader from './PageHeader';

const LEVEL_META = {
  error: { label: 'Error', color: 'error', icon: ErrorIcon },
  warn: { label: 'Aviso', color: 'warning', icon: WarningAmberIcon },
  success: { label: 'Éxito', color: 'success', icon: CheckCircleIcon },
  info: { label: 'Info', color: 'info', icon: InfoOutlinedIcon },
};

const actionBtnSx = {
  minHeight: 36,
  px: 1.5,
};

const FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'error', label: 'Errores' },
  { id: 'warn', label: 'Avisos' },
  { id: 'success', label: 'Éxitos' },
  { id: 'info', label: 'Info' },
];

function formatClock(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleString([], {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return String(value);
  }
}

function shortJid(jid) {
  if (!jid) return '';
  return String(jid).split('@')[0];
}

function EventRow({ event }) {
  const [open, setOpen] = useState(false);
  const meta = LEVEL_META[event.level] || LEVEL_META.info;
  const Icon = meta.icon;
  const hasPayload = Boolean(event.payload_json) || Boolean(event.detail);

  return (
    <Box>
      <ListItemButton
        onClick={() => hasPayload && setOpen((v) => !v)}
        alignItems="flex-start"
        sx={{
          py: 1.25,
          px: 1.5,
          borderRadius: 2,
          cursor: hasPayload ? 'pointer' : 'default',
          '&:hover': { bgcolor: hasPayload ? 'action.hover' : 'transparent' },
        }}
      >
        <ListItemAvatar sx={{ minWidth: 48, mt: 0.25 }}>
          <Avatar
            sx={{
              width: 36,
              height: 36,
              bgcolor: `${meta.color}.main`,
              color: '#fff',
            }}
          >
            <Icon sx={{ fontSize: 20 }} />
          </Avatar>
        </ListItemAvatar>
        <ListItemText
          primary={
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography fontWeight={600} variant="body2">
                {event.title}
              </Typography>
              <Chip size="small" label={meta.label} color={meta.color} variant="outlined" sx={{ height: 22 }} />
            </Stack>
          }
          secondary={
            <Stack component="span" spacing={0.25} mt={0.35}>
              <Typography component="span" variant="caption" color="text.secondary">
                {formatClock(event.created_at)}
                {event.remote_jid ? ` · ${shortJid(event.remote_jid)}` : ''}
                {event.event_type ? ` · ${event.event_type}` : ''}
              </Typography>
              {event.detail && !open ? (
                <Typography
                  component="span"
                  variant="body2"
                  color="text.secondary"
                  sx={{
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {event.detail}
                </Typography>
              ) : null}
            </Stack>
          }
        />
        {hasPayload ? (
          <Box sx={{ color: 'text.secondary', mt: 0.5 }}>{open ? <ExpandLessIcon /> : <ExpandMoreIcon />}</Box>
        ) : null}
      </ListItemButton>

      <Collapse in={open}>
        <Box px={2} pb={2} pl={{ xs: 2, sm: 9 }}>
          {event.detail ? (
            <Typography variant="body2" mb={1} color="text.primary">
              {event.detail}
            </Typography>
          ) : null}
          <Box
            component="pre"
            sx={{
              m: 0,
              p: 1.5,
              borderRadius: 2,
              bgcolor: '#f8f9fa',
              border: '1px solid',
              borderColor: 'divider',
              overflow: 'auto',
              fontSize: 12,
              maxHeight: 280,
            }}
          >
            {JSON.stringify(
              {
                id: event.id,
                event_type: event.event_type,
                level: event.level,
                remote_jid: event.remote_jid,
                detail: event.detail,
                payload: event.payload_json,
                created_at: event.created_at,
              },
              null,
              2
            )}
          </Box>
        </Box>
      </Collapse>
      <Divider sx={{ mx: 1.5 }} />
    </Box>
  );
}

export default function BotActivityPanel({ instance }) {
  const [diagnostics, setDiagnostics] = useState(null);
  const [events, setEvents] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showChecks, setShowChecks] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [diag, list] = await Promise.all([
        api.getBotDiagnostics(instance.id),
        api.listBotEvents(instance.id, { limit: 150 }),
      ]);
      setDiagnostics(diag);
      setEvents(list);
      if (diag && !diag.ready) setShowChecks(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [instance.id]);

  useEffect(() => {
    const socket = joinInstanceRoom(instance.evolution_instance_name);

    const onEvent = (event) => {
      if (!event) return;
      setEvents((prev) => {
        if (prev.some((row) => row.id === event.id)) return prev;
        return [event, ...prev].slice(0, 200);
      });
      api.getBotDiagnostics(instance.id).then(setDiagnostics).catch(() => {});
    };

    socket.on('bot_event', onEvent);
    return () => {
      socket.off('bot_event', onEvent);
      socket.emit('leave', instance.evolution_instance_name);
    };
  }, [instance.id, instance.evolution_instance_name]);

  const counts = useMemo(() => {
    const base = { all: events.length, error: 0, warn: 0, success: 0, info: 0 };
    for (const event of events) {
      if (base[event.level] !== undefined) base[event.level] += 1;
    }
    return base;
  }, [events]);

  const filtered = useMemo(() => {
    if (filter === 'all') return events;
    return events.filter((event) => event.level === filter);
  }, [events, filter]);

  const failedChecks = diagnostics?.checks?.filter((c) => !c.ok) || [];
  const okChecks = diagnostics?.checks?.filter((c) => c.ok) || [];

  async function clearLogs() {
    if (!confirm('¿Borrar todo el registro de esta instancia?')) return;
    await api.clearBotEvents(instance.id);
    setEvents([]);
    setDiagnostics(await api.getBotDiagnostics(instance.id));
  }

  return (
    <Stack spacing={2.5}>
      <PageHeader
        eyebrow="Monitoreo"
        title="Registro del bot"
        subtitle="Flujo en vivo: mensaje → LLM → respuesta o error."
        actions={
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button
              component={RouterLink}
              to={`/instances/${instance.id}/bot`}
              startIcon={<SettingsIcon />}
              variant="outlined"
              size="small"
              sx={actionBtnSx}
            >
              Config
            </Button>
            <Button
              onClick={load}
              startIcon={<RefreshIcon />}
              variant="outlined"
              size="small"
              color="inherit"
              sx={actionBtnSx}
            >
              Actualizar
            </Button>
            <Button
              onClick={clearLogs}
              startIcon={<DeleteOutlineIcon />}
              variant="outlined"
              size="small"
              color="error"
              sx={actionBtnSx}
            >
              Borrar
            </Button>
          </Stack>
        }
      />

      {diagnostics && (
        <Alert
          severity={diagnostics.ready ? 'success' : 'warning'}
          action={
            <Button color="inherit" size="small" onClick={() => setShowChecks((v) => !v)}>
              {showChecks ? 'Ocultar' : 'Detalle'}
            </Button>
          }
        >
          <Typography fontWeight={700}>
            {diagnostics.ready ? 'Listo para responder' : 'Hay bloqueos o fallas'}
          </Typography>
          <Typography variant="body2">{diagnostics.summary}</Typography>
        </Alert>
      )}

      {diagnostics && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {[
            { label: 'Entrantes', value: diagnostics.stats.incoming_24h },
            { label: 'Respuestas', value: diagnostics.stats.replies_24h },
            { label: 'Omitidos', value: diagnostics.stats.skipped_24h },
            {
              label: 'Errores',
              value: diagnostics.stats.errors_24h,
              color: diagnostics.stats.errors_24h ? 'error' : 'default',
            },
          ].map((stat) => (
            <Chip
              key={stat.label}
              label={`${stat.label}: ${stat.value}`}
              color={stat.color || 'default'}
              variant="outlined"
              sx={{ fontWeight: 600 }}
            />
          ))}
          <Chip
            icon={<FiberManualRecordIcon sx={{ fontSize: '12px !important', color: '#2E9E5B !important' }} />}
            label="En vivo"
            size="small"
            variant="outlined"
          />
        </Stack>
      )}

      <Collapse in={showChecks && Boolean(diagnostics)}>
        <Paper sx={{ p: 2 }}>
          <Typography variant="subtitle2" mb={1}>
            Checklist
          </Typography>
          <Stack spacing={1}>
            {(failedChecks.length ? failedChecks : okChecks).map((check) => (
              <Stack key={check.id} direction="row" spacing={1} alignItems="flex-start">
                {check.ok ? (
                  <CheckCircleIcon color="success" fontSize="small" sx={{ mt: 0.2 }} />
                ) : (
                  <ErrorIcon color="error" fontSize="small" sx={{ mt: 0.2 }} />
                )}
                <Box>
                  <Typography variant="body2" fontWeight={600}>
                    {check.label}
                  </Typography>
                  {check.hint ? (
                    <Typography variant="caption" color="text.secondary">
                      {check.hint}
                    </Typography>
                  ) : null}
                </Box>
              </Stack>
            ))}
            {failedChecks.length === 0 && diagnostics?.last_incoming ? (
              <Typography variant="caption" color="text.secondary">
                Último entrante: {formatClock(diagnostics.last_incoming.created_at)} ·{' '}
                {shortJid(diagnostics.last_incoming.remote_jid) || 'sin jid'}
              </Typography>
            ) : null}
          </Stack>
        </Paper>
      </Collapse>

      <Paper sx={{ overflow: 'hidden' }}>
        <Box px={2} pt={2} pb={1.5}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={filter}
            onChange={(_, value) => value && setFilter(value)}
            sx={{
              flexWrap: 'wrap',
              gap: 0.75,
              '& .MuiToggleButtonGroup-grouped': {
                border: '1px solid',
                borderColor: 'divider !important',
                borderRadius: '999px !important',
                px: 1.5,
                textTransform: 'none',
                '&.Mui-selected': {
                  bgcolor: '#e8f0fe',
                  color: '#174ea6',
                  borderColor: '#d2e3fc !important',
                  '&:hover': { bgcolor: '#d2e3fc' },
                },
              },
            }}
          >
            {FILTERS.map((item) => (
              <ToggleButton key={item.id} value={item.id}>
                {item.label}
                <Box component="span" sx={{ ml: 0.75, opacity: 0.8, fontSize: 12 }}>
                  {counts[item.id] ?? 0}
                </Box>
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>

        <Divider />

        {error && (
          <Alert severity="error" sx={{ m: 2 }}>
            {error}
          </Alert>
        )}

        {loading ? (
          <Stack spacing={1} p={2}>
            <Skeleton variant="rounded" height={64} />
            <Skeleton variant="rounded" height={64} />
            <Skeleton variant="rounded" height={64} />
          </Stack>
        ) : filtered.length === 0 ? (
          <Alert severity="info" sx={{ m: 2 }}>
            No hay eventos{filter !== 'all' ? ` de tipo “${FILTERS.find((f) => f.id === filter)?.label}”` : ''}.
            Mandá un WhatsApp y vas a ver el flujo acá.
          </Alert>
        ) : (
          <List disablePadding sx={{ maxHeight: 'min(62vh, 640px)', overflow: 'auto' }}>
            {filtered.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </List>
        )}
      </Paper>
    </Stack>
  );
}
