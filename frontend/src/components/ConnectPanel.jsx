import { useEffect, useRef, useState } from 'react';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Paper from '@mui/material/Paper';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import SyncIcon from '@mui/icons-material/Sync';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import { joinInstanceRoom } from '../socket';
import { api } from '../api';
import StatusChip from './StatusChip';

export default function ConnectPanel({ instance, onInstanceChange }) {
  const [qr, setQr] = useState(instance.last_qr_base64 || null);
  const [status, setStatus] = useState(instance.status);
  const [phone, setPhone] = useState(instance.phone_number || '');
  const [note, setNote] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const autoQrRequestedRef = useRef(false);

  useEffect(() => {
    setQr(instance.last_qr_base64 || null);
    setStatus(instance.status);
    setPhone(instance.phone_number || '');
  }, [instance]);

  const applyInstance = (next) => {
    if (!next) return;
    setStatus(next.status);
    setPhone(next.phone_number || '');
    setQr(next.status === 'connected' ? null : next.last_qr_base64 || null);
    onInstanceChange?.(next);
  };

  const syncStatus = async ({ silent = false } = {}) => {
    setSyncing(true);
    try {
      const next = await api.syncInstance(instance.id);
      applyInstance(next);
      if (!silent) {
        if (next.status === 'connected') {
          setNote('WhatsApp vinculado correctamente.');
        } else if (next.last_qr_base64) {
          setNote('QR listo. Escanealo con WhatsApp.');
        } else if (next.status === 'disconnected') {
          setNote('La instancia está desconectada. Generando un QR nuevo…');
        } else {
          setNote('Sigue pendiente. Si ya escaneaste, esperá unos segundos y volvé a sincronizar.');
        }
      }
      return next;
    } catch (err) {
      if (!silent) setNote(err.message || 'No se pudo sincronizar el estado.');
      return null;
    } finally {
      setSyncing(false);
    }
  };

  const reconnect = async ({ confirmFirst = true, silent = false } = {}) => {
    if (
      confirmFirst &&
      !confirm(
        'Esto desconecta WhatsApp de este dispositivo y genera un QR nuevo. ¿Continuar?'
      )
    ) {
      return null;
    }

    setReconnecting(true);
    if (!silent) setNote('Desconectando y generando QR…');
    setQr(null);
    setPhone('');
    setStatus('qr_pending');

    try {
      const next = await api.reconnectInstance(instance.id);
      applyInstance(next);
      if (next.last_qr_base64) {
        setNote('QR listo. Escanealo con WhatsApp.');
      } else {
        setNote('Sesión cerrada. Esperando QR desde Evolution…');
      }
      return next;
    } catch (err) {
      setNote(err.message || 'No se pudo reconectar.');
      await syncStatus({ silent: true });
      return null;
    } finally {
      setReconnecting(false);
    }
  };

  /** When disconnected / without QR, ask Evolution for a pairing code automatically. */
  const ensureQr = async () => {
    if (reconnecting || syncing) return;
    setNote('Generando QR automáticamente…');
    const synced = await syncStatus({ silent: true });
    if (synced?.status === 'connected') return;
    if (synced?.last_qr_base64) {
      setNote('QR listo. Escanealo con WhatsApp.');
      return;
    }
    await reconnect({ confirmFirst: false, silent: true });
  };

  useEffect(() => {
    if (status === 'connected') {
      autoQrRequestedRef.current = false;
      return;
    }
    if (qr) {
      autoQrRequestedRef.current = false;
      return;
    }
    if (autoQrRequestedRef.current || reconnecting || syncing) return;

    autoQrRequestedRef.current = true;
    ensureQr().catch(() => {
      setNote('No se pudo generar el QR automáticamente. Probá Reintentar o Reconectar.');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, qr, instance.id]);

  useEffect(() => {
    const socket = joinInstanceRoom(instance.evolution_instance_name);

    const onQr = (payload) => {
      if (payload?.base64) {
        setQr(payload.base64);
        setStatus('qr_pending');
        setNote('QR actualizado. Escanealo con WhatsApp.');
        autoQrRequestedRef.current = false;
      }
    };

    const onConnected = (payload) => {
      setStatus('connected');
      setQr(null);
      if (payload?.phoneNumber) setPhone(payload.phoneNumber);
      setNote('WhatsApp vinculado correctamente.');
      autoQrRequestedRef.current = false;
      api.getInstance(instance.id).then(onInstanceChange).catch(() => {});
    };

    const onDisconnected = () => {
      setStatus('disconnected');
      setQr(null);
      setPhone('');
      setNote('La instancia se desconectó. Generando QR…');
      autoQrRequestedRef.current = false;
      api.getInstance(instance.id).then(onInstanceChange).catch(() => {});
    };

    socket.on('qr', onQr);
    socket.on('connected', onConnected);
    socket.on('disconnected', onDisconnected);

    return () => {
      socket.off('qr', onQr);
      socket.off('connected', onConnected);
      socket.off('disconnected', onDisconnected);
      socket.emit('leave', instance.evolution_instance_name);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance.id, instance.evolution_instance_name, onInstanceChange]);

  const busy = syncing || reconnecting;
  const waitingForQr = status !== 'connected' && !qr;

  return (
    <Paper sx={{ p: { xs: 2.5, md: 3 } }}>
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="h2">Vinculación por QR</Typography>
          <Typography color="text.secondary" variant="body2" mt={0.5}>
            Escaneá el código con WhatsApp. Si la instancia está desconectada, el QR se genera
            solo. Para forzar un dispositivo nuevo, usá Reconectar.
          </Typography>
        </Box>

        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
          <StatusChip status={status} />
          {phone && (
            <Typography fontWeight={600} variant="body2">
              {phone}
            </Typography>
          )}
          <Button
            variant="outlined"
            startIcon={syncing ? <CircularProgress size={16} color="inherit" /> : <SyncIcon />}
            disabled={busy}
            onClick={() => {
              autoQrRequestedRef.current = false;
              syncStatus();
            }}
          >
            Sincronizar
          </Button>
          <Button
            variant="contained"
            color="primary"
            startIcon={
              reconnecting ? <CircularProgress size={16} color="inherit" /> : <QrCode2Icon />
            }
            disabled={busy}
            onClick={() => reconnect({ confirmFirst: true })}
          >
            Reconectar
          </Button>
        </Stack>

        {status === 'connected' && !reconnecting ? (
          <Alert severity="success" icon={<CheckCircleOutlineIcon />}>
            Conectado{phone ? ` · ${phone}` : ''}. Ya podés usar conversaciones y el bot.
          </Alert>
        ) : qr ? (
          <Stack alignItems="center" spacing={2} py={1}>
            <Box
              component="img"
              src={qr}
              alt="Código QR de WhatsApp"
              sx={{
                width: 280,
                maxWidth: '100%',
                borderRadius: 2,
                bgcolor: '#fff',
                p: 1.5,
              }}
            />
            <Typography color="text.secondary" variant="body2" textAlign="center">
              WhatsApp → Dispositivos vinculados → Vincular dispositivo
            </Typography>
          </Stack>
        ) : (
          <Stack spacing={1.5}>
            <Alert severity="info" icon={<CircularProgress size={18} />}>
              {busy
                ? 'Generando QR con Evolution…'
                : 'Esperando QR desde Evolution…'}
            </Alert>
            {waitingForQr && !busy ? (
              <Button
                variant="outlined"
                onClick={() => {
                  autoQrRequestedRef.current = false;
                  ensureQr();
                }}
              >
                Reintentar generar QR
              </Button>
            ) : null}
          </Stack>
        )}

        {note && <Typography color="text.secondary">{note}</Typography>}
      </Stack>
    </Paper>
  );
}
