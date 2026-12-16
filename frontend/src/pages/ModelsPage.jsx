import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import ModelFormDialog, { EMPTY_MODEL_FORM, PROVIDER_OPTIONS } from '../components/ModelFormDialog';
import PageHeader from '../components/PageHeader';

export default function ModelsPage() {
  const [models, setModels] = useState([]);
  const [suggestions, setSuggestions] = useState({});
  const [form, setForm] = useState(EMPTY_MODEL_FORM);
  const [editingId, setEditingId] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [list, suggested] = await Promise.all([api.listModels(), api.modelSuggestions()]);
      setModels(list);
      setSuggestions(suggested.models || suggested);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_MODEL_FORM);
    setDialogOpen(true);
    setOk('');
    setError('');
  }

  function startEdit(model) {
    setEditingId(model.id);
    setForm({
      name: model.name,
      provider: model.provider,
      model_id: model.model_id,
      api_key: '',
      is_enabled: Boolean(Number(model.is_enabled)),
    });
    setDialogOpen(true);
    setOk('');
    setError('');
  }

  async function handleSubmit(formData) {
    setSaving(true);
    setError('');
    setOk('');
    try {
      const payload = {
        name: formData.name.trim(),
        provider: formData.provider,
        model_id: formData.model_id.trim(),
        is_enabled: Boolean(formData.is_enabled),
      };
      if (formData.api_key.trim()) payload.api_key = formData.api_key.trim();

      if (editingId) {
        if (!payload.api_key) delete payload.api_key;
        await api.updateModel(editingId, payload);
        setOk('Modelo actualizado.');
      } else {
        if (!payload.api_key) throw new Error('La API key es obligatoria al crear un modelo.');
        await api.createModel(payload);
        setOk('Modelo creado.');
      }
      setDialogOpen(false);
      setEditingId(null);
      setForm(EMPTY_MODEL_FORM);
      await load();
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('¿Eliminar este modelo? Las instancias que lo usen quedarán sin modelo asignado.')) {
      return;
    }
    try {
      await api.deleteModel(id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  const providerLabel = useMemo(
    () => Object.fromEntries(PROVIDER_OPTIONS.map((p) => [p.id, p.label])),
    []
  );

  return (
    <div className="page">
      <PageHeader
        title="Modelos"
        subtitle="Gemini, OpenAI, Claude y Groq. Después asignalos en cada instancia."
        actions={
          <button type="button" className="pill-btn primary" onClick={startCreate}>
            Nuevo modelo
          </button>
        }
      />

      {ok && <div className="flash-ok">{ok}</div>}
      {error && <div className="flash-error">{error}</div>}

      {loading ? (
        <p className="page-sub">Cargando…</p>
      ) : models.length === 0 ? (
        <div className="flash-info">Todavía no hay modelos. Creá el primero con tu API key.</div>
      ) : (
        <>
          <div className="card-list">
            {models.map((model) => (
              <div key={model.id} className="kpi-card entity-card">
                <div>
                  <button type="button" className="link-name" onClick={() => startEdit(model)}>
                    {model.name}
                  </button>
                  <div className="muted">
                    {providerLabel[model.provider] || model.provider} · {model.model_id}
                  </div>
                  <div className="muted">{model.api_key_masked}</div>
                </div>
                <span className={`badge ${Number(model.is_enabled) ? 'badge-confirmed' : 'badge-low'}`}>
                  {Number(model.is_enabled) ? 'Habilitado' : 'Deshabilitado'}
                </span>
                <div className="table-actions">
                  <button type="button" className="pill-btn" onClick={() => startEdit(model)}>
                    Editar
                  </button>
                  <button type="button" className="pill-btn danger" onClick={() => handleDelete(model.id)}>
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
                  <th>Nombre</th>
                  <th>Proveedor</th>
                  <th>Model ID</th>
                  <th>API key</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {models.map((model) => (
                  <tr key={model.id}>
                    <td>
                      <button type="button" className="link-name" onClick={() => startEdit(model)}>
                        {model.name}
                      </button>
                    </td>
                    <td>{providerLabel[model.provider] || model.provider}</td>
                    <td>
                      <code>{model.model_id}</code>
                    </td>
                    <td>
                      <span className="muted">{model.api_key_masked}</span>
                    </td>
                    <td>
                      <span className={`badge ${Number(model.is_enabled) ? 'badge-confirmed' : 'badge-low'}`}>
                        {Number(model.is_enabled) ? 'Habilitado' : 'Deshabilitado'}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button type="button" className="pill-btn" onClick={() => startEdit(model)}>
                          Editar
                        </button>
                        <button type="button" className="pill-btn danger" onClick={() => handleDelete(model.id)}>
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

      <ModelFormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSubmit}
        initial={form}
        editing={Boolean(editingId)}
        suggestions={suggestions}
        saving={saving}
      />
    </div>
  );
}
