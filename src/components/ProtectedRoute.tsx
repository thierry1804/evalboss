import { ReactNode, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { Button } from './ui/Button';

interface ProtectedRouteProps {
  children: ReactNode;
  adminSeulement?: boolean;
}

export function ProtectedRoute({ children, adminSeulement }: ProtectedRouteProps) {
  const { user, role, loading, checkSession, signOut } = useAuthStore();
  const location = useLocation();
  const [verifie, setVerifie] = useState(false);

  useEffect(() => {
    checkSession().finally(() => setVerifie(true));
  }, [checkSession]);

  if (loading || !verifie) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4" />
          <p className="text-gray-600">Vérification de l'authentification...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  if (!role) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-gray-700">Ce compte n'a pas accès à l'administration.</p>
        <Button onClick={signOut}>Se déconnecter</Button>
      </div>
    );
  }

  if (adminSeulement && role !== 'admin') {
    return <Navigate to="/admin" replace />;
  }

  return <>{children}</>;
}
