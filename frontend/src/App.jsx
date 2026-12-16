import { Navigate, Route, Routes } from 'react-router-dom';
import Box from '@mui/material/Box';
import { AuthProvider, useAuth } from './auth';
import Layout from './components/Layout.jsx';
import InstancesPage from './pages/InstancesPage.jsx';
import InstanceDetailPage from './pages/InstanceDetailPage.jsx';
import ModelsPage from './pages/ModelsPage.jsx';
import LoginPage from './pages/LoginPage.jsx';

function RequireAuth({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ display: 'grid', minHeight: '100%', placeItems: 'center', color: '#70757a' }}>
        Cargando…
      </div>
    );
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<InstancesPage />} />
        <Route path="models" element={<ModelsPage />} />
        <Route path="instances/:id/*" element={<InstanceDetailPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Box height="100%" minHeight="100dvh">
        <AppRoutes />
      </Box>
    </AuthProvider>
  );
}
