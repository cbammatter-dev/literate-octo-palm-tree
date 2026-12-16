import { useEffect, useMemo, useRef, useState } from 'react';
import Avatar from '@mui/material/Avatar';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Tooltip from '@mui/material/Tooltip';
import InputAdornment from '@mui/material/InputAdornment';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Typography from '@mui/material/Typography';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import SendIcon from '@mui/icons-material/Send';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import SearchIcon from '@mui/icons-material/Search';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../api';
import { joinInstanceRoom } from '../socket';

function displayJid(jid) {
  return String(jid || '').split('@')[0];
}

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0]?.slice(0, 2) || '?').toUpperCase();
}

function formatClock(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatListTime(value) {
  if (!value) return '';
  try {
    const d = new Date(value);
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    return sameDay
      ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString([], { day: '2-digit', month: '2-digit' });
  } catch {
    return '';
  }
}

function dayKey(value) {
  try {
    const d = new Date(value);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  } catch {
    return '';
  }
}

function formatDayLabel(value) {
  try {
    const d = new Date(value);
    const now = new Date();
    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    if (dayKey(d) === dayKey(now)) return 'Hoy';
    if (dayKey(d) === dayKey(yesterday)) return 'Ayer';
    return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  } catch {
    return '';
  }
}

function avatarColor(seed) {
  const colors = ['#1a73e8', '#174ea6', '#137333', '#b06000', '#c5221f', '#5f6368', '#041e49'];
  let hash = 0;
  for (const ch of String(seed || '')) hash = (hash + ch.charCodeAt(0) * 17) % colors.length;
  return colors[hash];
}

function normalizePhoneToJid(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (raw.includes('@')) return raw;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return `${digits}@s.whatsapp.net`;
}

function Bubble({ message, showTail }) {
  const out = message.direction === 'out';
  const bot = Boolean(message.bot_replied);
  return (
    <div className={`chat-row ${out ? 'out' : 'in'}${showTail ? ' tail' : ''}`}>
      <div className={`chat-bubble ${out ? 'out' : 'in'}${bot ? ' bot' : ''}`}>
        {bot ? (
          <div className="chat-bot-label">
            <SmartToyIcon sx={{ fontSize: 13 }} />
            Bot
          </div>
        ) : null}
        <span className="chat-bubble-text">{message.content}</span>
        <span className="chat-meta">
          {formatClock(message.created_at)}
          {out ? <DoneAllIcon sx={{ fontSize: 14 }} /> : null}
        </span>
      </div>
    </div>
  );
}

export default function ChatsPanel({ instance }) {
  const [conversations, setConversations] = useState([]);
  const [selectedJid, setSelectedJid] = useState('');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [paused, setPaused] = useState([]);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatPhone, setNewChatPhone] = useState('');
  const [newChatBusy, setNewChatBusy] = useState(false);
  const [newChatError, setNewChatError] = useState('');
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  const isPaused = useMemo(
    () => paused.some((row) => row.remote_jid === selectedJid),
    [paused, selectedJid]
  );

  const selectedChat = useMemo(
    () => conversations.find((c) => c.remote_jid === selectedJid),
    [conversations, selectedJid]
  );

  const filteredConversations = useMemo(() => {
    let list = conversations;
    if (filter === 'paused') {
      const pausedSet = new Set(paused.map((p) => p.remote_jid));
      list = list.filter((c) => pausedSet.has(c.remote_jid));
    }
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) => {
      const name = (c.push_name || displayJid(c.remote_jid)).toLowerCase();
      const preview = String(c.last_content || '').toLowerCase();
      return name.includes(q) || preview.includes(q) || displayJid(c.remote_jid).includes(q);
    });
  }, [conversations, query, filter, paused]);

  const timeline = useMemo(() => {
    const items = [];
    let lastDay = '';
    let prevDir = null;
    for (const message of messages) {
      const key = dayKey(message.created_at);
      if (key && key !== lastDay) {
        items.push({ type: 'day', id: `day-${key}`, label: formatDayLabel(message.created_at) });
        lastDay = key;
        prevDir = null;
      }
      const showTail = message.direction !== prevDir;
      items.push({ type: 'message', id: message.id, message, showTail });
      prevDir = message.direction;
    }
    return items;
  }, [messages]);

  async function loadConversations() {
    const list = await api.listConversations(instance.id);
    setConversations(list);
    return list;
  }

  async function loadMessages(jid) {
    if (!jid) return;
    setMessages(await api.listMessages(instance.id, jid));
  }

  async function loadPaused() {
    setPaused(await api.listPaused(instance.id));
  }

  useEffect(() => {
    Promise.all([loadConversations(), loadPaused()])
      .then(([list]) => {
        const desktop =
          typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches;
        if (desktop && !selectedJid && list?.[0]?.remote_jid) {
          setSelectedJid(list[0].remote_jid);
        }
      })
      .catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance.id]);

  useEffect(() => {
    if (selectedJid) {
      loadMessages(selectedJid).catch((err) => setError(err.message));
    }
  }, [selectedJid, instance.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, selectedJid]);

  useEffect(() => {
    const socket = joinInstanceRoom(instance.evolution_instance_name);

    const onMessage = (message) => {
      if (!message || Number(message.instance_id) !== Number(instance.id)) return;

      setConversations((prev) => {
        const existing = prev.find((c) => c.remote_jid === message.remote_jid);
        const others = prev.filter((c) => c.remote_jid !== message.remote_jid);
        return [
          {
            remote_jid: message.remote_jid,
            last_message_at: message.created_at,
            last_content: message.content,
            push_name: message.push_name || existing?.push_name,
            message_count: (existing?.message_count || 0) + 1,
          },
          ...others,
        ];
      });

      if (message.remote_jid === selectedJid) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, message];
        });
      }
    };

    socket.on('message', onMessage);
    return () => {
      socket.off('message', onMessage);
      socket.emit('leave', instance.evolution_instance_name);
    };
  }, [instance.id, instance.evolution_instance_name, selectedJid]);

  async function handleSend(e) {
    e?.preventDefault?.();
    if (sending) return;
    if (!selectedJid) {
      setError('Seleccioná un chat antes de enviar.');
      return;
    }
    const text = draft.trim();
    if (!text) {
      setError('Escribí un mensaje para enviar.');
      return;
    }
    if (instance?.status && instance.status !== 'connected') {
      setError('La instancia no está conectada. Andá a Vinculación y escaneá el QR.');
      return;
    }

    setSending(true);
    setError('');
    try {
      const message = await api.sendMessage(instance.id, {
        remoteJid: selectedJid,
        text,
      });
      if (!message?.id) {
        throw new Error('El servidor no confirmó el mensaje. Reintentá.');
      }
      setDraft('');
      setMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
      loadConversations().catch(() => {});
      inputRef.current?.focus();
    } catch (err) {
      setError(err.message || 'No se pudo enviar el mensaje');
    } finally {
      setSending(false);
    }
  }

  async function togglePause() {
    if (!selectedJid) return;
    try {
      if (isPaused) {
        setPaused(await api.resumeChat(instance.id, selectedJid));
      } else {
        setPaused(await api.pauseChat(instance.id, selectedJid));
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitNewChat() {
    const jid = normalizePhoneToJid(newChatPhone);
    if (!jid) {
      setNewChatError('Ingresá un número de teléfono válido.');
      return;
    }

    setNewChatError('');
    setNewChatBusy(true);
    try {
      setDraft('');
      setSelectedJid(jid);
      setNewChatOpen(false);
      loadConversations().catch(() => {});
    } catch (err) {
      setNewChatError(err?.message || 'No se pudo iniciar el chat');
    } finally {
      setNewChatBusy(false);
    }
  }

  const contactName = selectedChat?.push_name || displayJid(selectedJid);
  const contactPhone = displayJid(selectedJid);

  return (
    <div className={`chat-shell${selectedJid ? ' has-thread' : ''}`}>
      <aside className="chat-list">
        <div className="chat-list-head">
          <h2>Chats</h2>
          <button
            type="button"
            className="pill-btn primary chat-new-btn"
            onClick={() => {
              setNewChatError('');
              setNewChatPhone('');
              setNewChatOpen(true);
            }}
          >
            <AddIcon sx={{ fontSize: 18 }} />
            Nuevo
          </button>
        </div>

        <div className="chat-list-tools">
          <TextField
            size="small"
            fullWidth
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar chat"
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ color: '#70757a', fontSize: 18 }} />
                  </InputAdornment>
                ),
              },
            }}
            sx={{
              '& .MuiOutlinedInput-root': {
                borderRadius: 999,
                height: 36,
                bgcolor: '#f8f9fa',
                '& fieldset': { borderColor: '#dadce0' },
                '&.Mui-focused fieldset': { borderColor: '#1a73e8' },
              },
            }}
          />
          <div className="chat-filters">
            <button
              type="button"
              className={`sitemap-btn${filter === 'all' ? ' active' : ''}`}
              onClick={() => setFilter('all')}
            >
              Todos
            </button>
            <button
              type="button"
              className={`sitemap-btn${filter === 'paused' ? ' active' : ''}`}
              onClick={() => setFilter('paused')}
            >
              Pausados
            </button>
          </div>
        </div>

        <div className="chat-list-body">
          {filteredConversations.length === 0 ? (
            <p className="chat-empty">Sin conversaciones</p>
          ) : (
            filteredConversations.map((chat) => {
              const name = chat.push_name || displayJid(chat.remote_jid);
              const selected = selectedJid === chat.remote_jid;
              const pausedChat = paused.some((row) => row.remote_jid === chat.remote_jid);
              return (
                <button
                  key={chat.remote_jid}
                  type="button"
                  className={`chat-item${selected ? ' selected' : ''}`}
                  onClick={() => setSelectedJid(chat.remote_jid)}
                >
                  <Avatar
                    sx={{
                      bgcolor: avatarColor(name),
                      width: 40,
                      height: 40,
                      fontSize: 14,
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    {initials(name)}
                  </Avatar>
                  <span className="chat-item-copy">
                    <span className="chat-item-top">
                      <span className="chat-item-name">{name}</span>
                      <span className="chat-item-time">{formatListTime(chat.last_message_at)}</span>
                    </span>
                    <span className="chat-item-preview">
                      {pausedChat ? <span className="chat-pause-dot" /> : null}
                      {chat.last_content || '—'}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>

      <section className="chat-thread">
        {!selectedJid ? (
          <div className="chat-placeholder">
            <div className="chat-placeholder-icon">💬</div>
            <h2>Elegí un chat</h2>
            <p>Los mensajes de esta instancia aparecen acá. También podés iniciar uno nuevo.</p>
          </div>
        ) : (
          <>
            <header className="chat-thread-head">
              <IconButton
                className="chat-back"
                onClick={() => setSelectedJid('')}
                aria-label="Volver a la lista"
                size="small"
              >
                <ArrowBackIcon />
              </IconButton>
              <Avatar
                sx={{
                  bgcolor: avatarColor(contactName),
                  width: 36,
                  height: 36,
                  fontWeight: 600,
                  fontSize: 14,
                }}
              >
                {initials(contactName)}
              </Avatar>
              <div className="chat-thread-who">
                <strong>{contactName}</strong>
                <span>
                  {isPaused
                    ? 'Bot pausado'
                    : contactPhone !== contactName
                      ? contactPhone
                      : 'WhatsApp'}
                </span>
              </div>
              <Tooltip title={isPaused ? 'Reanudar bot' : 'Pausar bot'}>
                <button
                  type="button"
                  className={`pill-btn${isPaused ? ' danger' : ''}`}
                  onClick={togglePause}
                >
                  {isPaused ? <PlayArrowIcon sx={{ fontSize: 18 }} /> : <PauseIcon sx={{ fontSize: 18 }} />}
                  <span className="chat-pause-label">{isPaused ? 'Reanudar' : 'Pausar'}</span>
                </button>
              </Tooltip>
            </header>

            <div className="chat-messages">
              {timeline.length === 0 ? (
                <p className="chat-empty">Todavía no hay mensajes</p>
              ) : (
                <>
                  {timeline.map((item) =>
                    item.type === 'day' ? (
                      <div key={item.id} className="chat-day">
                        <span>{item.label}</span>
                      </div>
                    ) : (
                      <Bubble key={item.id} message={item.message} showTail={item.showTail} />
                    )
                  )}
                  <div ref={bottomRef} />
                </>
              )}
            </div>

            {isPaused ? <div className="chat-paused-bar">Bot pausado · estás respondiendo vos</div> : null}

            {error ? (
              <Alert severity="error" onClose={() => setError('')} sx={{ borderRadius: 0, py: 0.25 }}>
                {error}
              </Alert>
            ) : null}

            <form className="chat-composer" onSubmit={handleSend}>
              <TextField
                inputRef={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Escribí un mensaje"
                size="small"
                fullWidth
                multiline
                maxRows={5}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend(e);
                  }
                }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    bgcolor: '#fff',
                    borderRadius: '22px',
                    fontSize: 15,
                    py: 0.4,
                    '& fieldset': { borderColor: '#dadce0' },
                    '&.Mui-focused fieldset': { borderColor: '#1a73e8' },
                  },
                }}
              />
              <IconButton
                type="submit"
                disabled={sending || !draft.trim()}
                className="chat-send"
                aria-label="Enviar"
              >
                {sending ? <CircularProgress size={18} color="inherit" /> : <SendIcon />}
              </IconButton>
            </form>
          </>
        )}
      </section>

      <Dialog
        open={newChatOpen}
        onClose={() => (!newChatBusy ? setNewChatOpen(false) : null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Iniciar nuevo chat</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          <TextField
            autoFocus
            label="Número de teléfono"
            value={newChatPhone}
            onChange={(e) => setNewChatPhone(e.target.value)}
            type="tel"
            inputProps={{ inputMode: 'tel' }}
            fullWidth
            required
            placeholder="Ej: 5493513299010"
          />
          {newChatError ? (
            <Alert severity="error" sx={{ mt: 2, borderRadius: 2 }}>
              {newChatError}
            </Alert>
          ) : (
            <Typography sx={{ mt: 2, color: 'text.secondary', fontSize: 12.5, lineHeight: 1.4 }}>
              Podés ingresar el número con o sin “+”. Se usará para abrir el chat y luego enviar mensajes.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewChatOpen(false)} disabled={newChatBusy}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            onClick={submitNewChat}
            disabled={newChatBusy || !newChatPhone.trim()}
            startIcon={newChatBusy ? <CircularProgress size={16} color="inherit" /> : null}
          >
            Abrir chat
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
