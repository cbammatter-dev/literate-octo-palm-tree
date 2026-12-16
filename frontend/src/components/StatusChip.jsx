const LABELS = {
  created: 'Creada',
  qr_pending: 'Esperando QR',
  connected: 'Conectada',
  disconnected: 'Desconectada',
};

const CLASSES = {
  created: 'badge-draft',
  qr_pending: 'badge-low',
  connected: 'badge-confirmed',
  disconnected: 'badge-cancelled',
};

export default function StatusChip({ status }) {
  const key = String(status || '').toLowerCase();
  return (
    <span className={`badge ${CLASSES[key] || 'badge-draft'}`}>
      {LABELS[key] || status || '—'}
    </span>
  );
}
