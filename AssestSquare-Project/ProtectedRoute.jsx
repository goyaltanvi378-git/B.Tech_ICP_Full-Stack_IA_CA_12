// Thin wrapper around the auth context. If Person 3 already has ProtectedRoute/RoleRoute, delete this file
// and import theirs in AppRoutes.jsx instead.
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Spinner } from '@/components/common/States';

export default function ProtectedRoute({ role }) {
  const { user, loading, isAuthenticated } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner label="Checking your session…" />;
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (role && user.role !== role) return <Navigate to="/403" replace />;
  return <Outlet />;
}
