import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import StatusChip from '../components/StatusChip';
import PageHeader from '../components/PageHeader';

export default function InstancesPage() {
  const navigate = useNavigate();
  const [instances, setInstances] = useState([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      setInstances(await api.listInstances());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError('');
    try {
      const result = await api.createInstance({ name: name.trim() });
      setName('');
      navigate(`/instances/${result.instance.id}/connect`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('¿Eliminar esta instancia?')) return;
    try {
      await api.deleteInstance(id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="page">
      <PageHeader
        title="Instancias"
        actions={
          <form onSubmit={handleCreate} className="toolbar-form">
            <input
              className="pill-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre interno"
              required
            />
            <button type="submit" className="pill-btn primary" disabled={creating}>
              {creating ? 'Creando…' : 'Conectar WhatsApp'}
            </button>
          </form>
        }
      />

      {error && <div className="flash-error">{error}</div>}

      {loading ? (
        <p className="page-sub">Cargando…</p>
      ) : instances.length === 0 ? (
        <div className="flash-info">Todavía no hay instancias. Creá la primera arriba.</div>
      ) : (
        <>
          <div className="card-list">
            {instances.map((instance) => (
              <div key={instance.id} className="kpi-card entity-card">
                <div>
                  <Link className="link-name" to={`/instances/${instance.id}/bot`}>
                    {instance.name}
                  </Link>
                  <div className="muted">
                    {instance.phone_number || 'Sin número'} · {instance.evolution_instance_name}
                  </div>
                </div>
                <StatusChip status={instance.status} />
                <div className="table-actions">
                  <Link className="pill-btn" to={`/instances/${instance.id}/connect`}>
                    QR
                  </Link>
                  <Link className="pill-btn" to={`/instances/${instance.id}/chats`}>
                    Chats
                  </Link>
                  <Link className="pill-btn" to={`/instances/${instance.id}/bot`}>
                    Bot
                  </Link>
                  <button className="pill-btn danger" type="button" onClick={() => handleDelete(instance.id)}>
                    Borrar
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="table-wrap desktop-table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Instancia</th>
                  <th>Estado</th>
                  <th>Número</th>
                  <th>Evolution</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {instances.map((instance) => (
                  <tr key={instance.id}>
                    <td>
                      <Link className="link-name" to={`/instances/${instance.id}/bot`}>
                        {instance.name}
                      </Link>
                    </td>
                    <td>
                      <StatusChip status={instance.status} />
                    </td>
                    <td>{instance.phone_number || '—'}</td>
                    <td>
                      <span className="muted">{instance.evolution_instance_name}</span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <Link className="pill-btn" to={`/instances/${instance.id}/connect`}>
                          QR
                        </Link>
                        <Link className="pill-btn" to={`/instances/${instance.id}/chats`}>
                          Chats
                        </Link>
                        <Link className="pill-btn" to={`/instances/${instance.id}/bot`}>
                          Bot
                        </Link>
                        <button className="pill-btn danger" type="button" onClick={() => handleDelete(instance.id)}>
                          Borrar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
