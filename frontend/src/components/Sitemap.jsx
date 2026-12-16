import { NavLink, useLocation } from 'react-router-dom';

const TAB_LABELS = {
  connect: 'Vinculación',
  chats: 'Conversaciones',
  bot: 'Bot',
  activity: 'Registro',
};

function crumbsFor(pathname) {
  if (pathname.startsWith('/models')) {
    return [
      { to: '/', label: 'Instancias', end: true },
      { to: '/models', label: 'Modelos' },
    ];
  }

  const match = pathname.match(/^\/instances\/([^/]+)(?:\/([^/]+))?/);
  if (match) {
    const id = match[1];
    const tab = match[2] && TAB_LABELS[match[2]] ? match[2] : 'connect';
    return [
      { to: '/', label: 'Instancias', end: true },
      { to: `/instances/${id}/${tab}`, label: TAB_LABELS[tab] },
    ];
  }

  return [{ to: '/', label: 'Instancias', end: true }];
}

export default function Sitemap() {
  const { pathname } = useLocation();
  const crumbs = crumbsFor(pathname);

  return (
    <nav className="sitemap" aria-label="Sitio">
      {crumbs.map((item, index) => (
        <span key={`${item.to}-${item.label}`} className="contents">
          {index > 0 && <span className="sitemap-sep">/</span>}
          <NavLink
            to={item.to}
            end={item.end}
            className={({ isActive }) => `sitemap-btn${isActive ? ' active' : ''}`}
          >
            {item.label}
          </NavLink>
        </span>
      ))}
    </nav>
  );
}
