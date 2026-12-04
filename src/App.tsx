import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Home } from './pages/Home';
import { Questionnaire } from './pages/Questionnaire';
import { Resultats } from './pages/Resultats';
import { EvaluationView } from './pages/EvaluationView';
import { Login } from './pages/Admin/Login';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Dashboard } from './pages/Admin/Dashboard';
import { Evaluations } from './pages/Admin/Evaluations';
import { EvaluationDetail } from './pages/Admin/EvaluationDetail';
import { Questions } from './pages/Admin/Questions';
import { Collaborateurs } from './pages/Admin/Collaborateurs';
import { Referentiels } from './pages/Admin/Referentiels';
import { Utilisateurs } from './pages/Admin/Utilisateurs';
import { ParametresIA } from './pages/Admin/ParametresIA';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Routes publiques */}
        <Route path="/" element={<Home />} />
        <Route path="/questionnaire/:evaluationId" element={<Questionnaire />} />
        <Route path="/resultats/:evaluationId" element={<Resultats />} />
        <Route
          path="/evaluation/:id"
          element={
            <ProtectedRoute>
              <EvaluationView />
            </ProtectedRoute>
          }
        />

        {/* Routes admin - non protégées */}
        <Route path="/admin/login" element={<Login />} />

        {/* Routes admin - protégées */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/evaluations"
          element={
            <ProtectedRoute>
              <Evaluations />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/evaluations/:id"
          element={
            <ProtectedRoute>
              <EvaluationDetail />
            </ProtectedRoute>
          }
        />

        {/* Routes réservées aux administrateurs */}
        {[
          { path: '/admin/questions', page: <Questions /> },
          { path: '/admin/collaborateurs', page: <Collaborateurs /> },
          { path: '/admin/referentiels', page: <Referentiels /> },
          { path: '/admin/utilisateurs', page: <Utilisateurs /> },
          { path: '/admin/ia', page: <ParametresIA /> },
        ].map(({ path, page }) => (
          <Route key={path} path={path} element={<ProtectedRoute adminSeulement>{page}</ProtectedRoute>} />
        ))}

        {/* Redirection par défaut */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
