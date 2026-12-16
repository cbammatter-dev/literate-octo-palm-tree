import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, useParams, useLocation } from 'react-router-dom';
import { api } from '../api';
import StatusChip from '../components/StatusChip';
import PageHeader from '../components/PageHeader';
import ConnectPanel from '../components/ConnectPanel.jsx';
import ChatsPanel from '../components/ChatsPanel.jsx';
import BotPanel from '../components/BotPanel.jsx';
import BotActivityPanel from '../components/BotActivityPanel.jsx';

const TABS = [
  { path: 'connect', label: 'Vinculación' },
  { path: 'chats', label: 'Conversaciones' },
  { path: 'bot', label: 'Bot' },
  { path: 'activity', label: 'Registro' },
];

export default function InstanceDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const [instance, setInstance] = useState(null);
  const [error, setError] = useState('');

  async function load() {
    try {
      setInstance(await api.getInstance(id));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, [id]);

  const segment = location.pathname.split('/').pop();
  const tabValue = TABS.some((t) => t.path === segment) ? segment : 'connect';
  const fill = tabValue === 'chats';

  if (error) {
    return (
      <div className="page">
        <div className="flash-error">{error}</div>
      </div>
    );
  }

  if (!instance) {
    return (
      <div className="page">
        <p className="page-sub">Cargando…</p>
      </div>
    );
  }

  return (
    <div className={fill ? 'page-fill page-fill-chat' : 'page'}>
      {fill ? (
        <div className="chat-chrome">
          <div className="chat-chrome-id">
            <span className="chat-chrome-name">{instance.name}</span>
            <StatusChip status={instance.status} />
          </div>
          <div className="tab-pills tab-pills-inline">
            {TABS.map((tab) => (
              <NavLink
                key={tab.path}
                to={`/instances/${id}/${tab.path}`}
                className={`sitemap-btn${tabValue === tab.path ? ' active' : ''}`}
              >
                {tab.label}
              </NavLink>
            ))}
          </div>
        </div>
      ) : (
        <>
          <PageHeader
            title={instance.name}
            subtitle={`${instance.evolution_instance_name}${
              instance.phone_number ? ` · ${instance.phone_number}` : ''
            }`}
            actions={<StatusChip status={instance.status} />}
          />
          <div className="tab-pills">
            {TABS.map((tab) => (
              <NavLink
                key={tab.path}
                to={`/instances/${id}/${tab.path}`}
                className={`sitemap-btn${tabValue === tab.path ? ' active' : ''}`}
              >
                {tab.label}
              </NavLink>
            ))}
          </div>
        </>
      )}

      <div className={fill ? 'page-fill-body' : undefined}>
        <Routes>
          <Route
            path="connect"
            element={<ConnectPanel instance={instance} onInstanceChange={setInstance} />}
          />
          <Route path="chats" element={<ChatsPanel instance={instance} />} />
          <Route path="bot" element={<BotPanel instance={instance} />} />
          <Route path="activity" element={<BotActivityPanel instance={instance} />} />
          <Route
            path="*"
            element={<ConnectPanel instance={instance} onInstanceChange={setInstance} />}
          />
        </Routes>
      </div>
    </div>
  );
}
