import { useState, FormEvent, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/PageHeader';
import { FormInput } from '../../components/forms';

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const signIn = useAuthStore((state) => state.signIn);
  const checkSession = useAuthStore((state) => state.checkSession);
  const user = useAuthStore((state) => state.user);
  const error = useAuthStore((state) => state.error);
  const loading = useAuthStore((state) => state.loading);

  // Vérifier si l'utilisateur est déjà connecté au montage
  useEffect(() => {
    checkSession();
  }, [checkSession]);

  // Rediriger si déjà connecté
  useEffect(() => {
    if (user) {
      const origine = (location.state as any)?.from;
      const from = origine ? origine.pathname + origine.search : '/admin';
      navigate(from, { replace: true });
    }
  }, [user, navigate, location]);

  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const success = await signIn(formData.email, formData.password);
    
    if (success) {
      // Rediriger vers la page d'origine ou le dashboard
      const origine = (location.state as any)?.from;
      const from = origine ? origine.pathname + origine.search : '/admin';
      navigate(from, { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      <PageHeader title="Connexion manager" subtitle={<p>Accédez à l'interface d'administration</p>} width="max-w-md" />
      <main className="relative mx-auto -mt-10 max-w-md px-4">
        <Card className="rounded-2xl border border-gray-200 p-6 shadow-xl shadow-gray-200/60 sm:p-8">

          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg">
                {error}
              </div>
            )}

            <FormInput
              type="email"
              label="Email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
              placeholder="manager@example.com"
              autoComplete="email"
            />

            <FormInput
              type="password"
              label="Mot de passe"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              required
              autoComplete="current-password"
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full rounded-xl shadow-lg shadow-primary-600/25"
              isLoading={loading}
            >
              Se connecter
            </Button>
          </form>
        </Card>
        <p className="mt-5 text-center text-sm">
          <Link to="/" className="font-medium text-primary-700 hover:underline">
            Retour à l'auto-évaluation
          </Link>
        </p>
      </main>
    </div>
  );
}

