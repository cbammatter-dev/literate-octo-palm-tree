import { NavLink, Outlet, Link as RouterLink, useLocation } from 'react-router-dom';
import { useState } from 'react';
import MenuIcon from '@mui/icons-material/Menu';
import CloseIcon from '@mui/icons-material/Close';
import LogoutIcon from '@mui/icons-material/Logout';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import SmartphoneIcon from '@mui/icons-material/Smartphone';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import { useAuth } from '../auth';
import { disconnectSocket } from '../socket';
import PoweredBy from './PoweredBy';
import Sitemap from './Sitemap';

const NAV = [
  { to: '/', label: 'Instancias', icon: SmartphoneIcon, match: (path) => path === '/' || path.startsWith('/instances') },
  { to: '/models', label: 'Modelos', icon: SmartToyOutlinedIcon, match: (path) => path.startsWith('/models') },
];

const DESKTOP = '(min-width: 1024px)';

function isDesktop() {
  return typeof window !== 'undefined' && window.matchMedia(DESKTOP).matches;
}

export default function Layout() {
  const { user, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  async function handleLogout() {
    await logout();
    disconnectSocket();
  }

  function handleMenu() {
    if (isDesktop()) setSidebarCollapsed((value) => !value);
    else setDrawerOpen(true);
  }

  return (
    <div className={`app-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
      <header className="app-header">
        <button className="icon-btn menu-toggle" type="button" onClick={handleMenu} aria-label="Menú">
          <MenuIcon sx={{ fontSize: 22 }} />
        </button>
        <RouterLink to="/" className="app-brand">
          <div className="app-brand-icon">
            <WhatsAppIcon sx={{ fontSize: { xs: 18, sm: 22 } }} />
          </div>
          <div className="app-brand-copy">
            <div className="app-brand-title">WhatsApp Gateway</div>
            <div className="app-brand-sub">ProfesIA</div>
          </div>
        </RouterLink>
        <div className="app-header-actions">
          <span className="app-header-user">{user?.username || user?.name || ''}</span>
          <button className="icon-btn" type="button" onClick={handleLogout} title="Salir" aria-label="Salir">
            <LogoutIcon fontSize="small" />
          </button>
        </div>
      </header>
      <Sitemap />
      {drawerOpen && (
        <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <div className="drawer-dim" />
          <aside className="drawer-panel" onClick={(ev) => ev.stopPropagation()}>
            <div className="drawer-head">
              Menú
              <button className="icon-btn" type="button" onClick={() => setDrawerOpen(false)} aria-label="Cerrar">
                <CloseIcon fontSize="small" />
              </button>
            </div>
            <Nav onPick={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}
      <div className="app-body">
        <aside className="app-sidebar">
          <Nav />
        </aside>
        <main className="app-main">
          <Outlet />
        </main>
      </div>
      <PoweredBy />
    </div>
  );
}

function Nav({ onPick }) {
  const location = useLocation();
  return (
    <nav>
      {NAV.map((item) => {
        const active = item.match(location.pathname);
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={`nav-link${active ? ' active' : ''}`}
            onClick={onPick}
          >
            <item.icon sx={{ fontSize: 18 }} />
            {item.label}
          </NavLink>
        );
      })}
    </nav>
  );
}
