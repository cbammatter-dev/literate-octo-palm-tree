import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth';
import PoweredBy from '../components/PoweredBy';

const REMEMBER_KEY = 'profesia.login.username';

export default function LoginPage() {
  const { login, isAuthenticated, loading } = useAuth();
  const [username, setUsername] = useState(() => localStorage.getItem(REMEMBER_KEY) || '');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(() => Boolean(localStorage.getItem(REMEMBER_KEY)));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && isAuthenticated) return <Navigate to="/" replace />;

  async function submit(ev) {
    ev.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(username.trim(), password);
      if (remember) {
        localStorage.setItem(REMEMBER_KEY, username.trim());
      } else {
        localStorage.removeItem(REMEMBER_KEY);
      }
    } catch (err) {
      setError(err.message || 'No se pudo iniciar sesión');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-body">
        <form onSubmit={submit} className="login-card">
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 24, color: '#3c4043' }}>WhatsApp Gateway</div>
            <div style={{ fontSize: 14, color: '#70757a' }}>Instancias, chats y chatbot</div>
          </div>
          {error && <div className="flash-error">{error}</div>}
          <label className="field" style={{ marginBottom: 12 }}>
            <span>Usuario</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
              required
            />
          </label>
          <label className="field" style={{ marginBottom: 12 }}>
            <span>Contraseña</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          <label className="login-check">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            Recordarme
          </label>
          <button type="submit" className="login-submit" disabled={busy}>
            {busy ? 'Entrando…' : 'Ingresar'}
          </button>
        </form>
      </div>
      <PoweredBy />
    </div>
  );
}
