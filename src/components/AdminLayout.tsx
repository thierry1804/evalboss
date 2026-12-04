import { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, ListChecks, LogOut, HelpCircle, Users, Library, Contact, Sparkles } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { PageHeader } from './PageHeader';

interface AdminLayoutProps {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}

const LINKS = [
  { to: '/admin', label: 'Tableau de bord', icon: LayoutDashboard, end: true },
  { to: '/admin/evaluations', label: 'Évaluations', icon: ListChecks, end: false },
  { to: '/admin/questions', label: 'Questionnaire', icon: HelpCircle, end: false, admin: true },
  { to: '/admin/collaborateurs', label: 'Collaborateurs', icon: Contact, end: false, admin: true },
  { to: '/admin/referentiels', label: 'Référentiels', icon: Library, end: false, admin: true },
  { to: '/admin/utilisateurs', label: 'Utilisateurs', icon: Users, end: false, admin: true },
  { to: '/admin/ia', label: 'IA', icon: Sparkles, end: false, admin: true },
];

export const HEADER_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white';

export function AdminLayout({ title, subtitle, actions, children }: AdminLayoutProps) {
  const navigate = useNavigate();
  const signOut = useAuthStore((state) => state.signOut);
  const user = useAuthStore((state) => state.user);
  const role = useAuthStore((state) => state.role);
  const liens = LINKS.filter((lien) => !lien.admin || role === 'admin');

  const handleSignOut = async () => {
    await signOut();
    navigate('/admin/login');
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      <nav className="sticky top-0 z-30 bg-gray-900 text-white shadow-lg">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-1 px-4 sm:px-6 lg:px-8">
          <span className="mr-3 hidden font-bold tracking-widest text-ia-cyanLight xl:block">BOSS</span>
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {liens.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              title={label}
              end={end}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive ? 'bg-white/15 text-white' : 'text-gray-300 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon size={16} aria-hidden="true" />
              <span className="sr-only lg:not-sr-only">{label}</span>
            </NavLink>
          ))}
          </div>
          <div className="ml-auto flex shrink-0 items-center">
            <span className="sr-only">{user?.email}</span>
            <button
              type="button"
              onClick={handleSignOut}
              title={`Déconnexion (${user?.email})`}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-300 hover:bg-white/10 hover:text-white"
            >
              <LogOut size={16} aria-hidden="true" />
              <span className="sr-only">Déconnexion</span>
            </button>
          </div>
        </div>
      </nav>

      <PageHeader title={title} subtitle={subtitle} width="max-w-7xl">
        {actions && <div className="mt-4 flex flex-wrap gap-3">{actions}</div>}
      </PageHeader>

      <main className="relative mx-auto -mt-10 max-w-[84rem] px-4 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
