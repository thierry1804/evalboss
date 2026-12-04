import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { HEADER_BUTTON } from './AdminLayout';
import { etatPostes, listerVersions } from '../lib/questionnaires';
import { optionsPostes } from '../lib/referentiels';
import { useAuthStore } from '../store/authStore';

// Rappel aux administrateurs : postes sans questionnaire ou à revoir
export function AlerteQuestionnaires() {
  const role = useAuthStore((state) => state.role);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    if (role !== 'admin') return;
    listerVersions()
      .then((versions) => {
        const etat = etatPostes(optionsPostes().map((p) => p.value), versions);
        setTotal(etat.sansQuestionnaire.length + etat.aReviser.length);
      })
      .catch((e) => console.error('Questionnaires indisponibles:', e));
  }, [role]);

  if (!total) return null;
  return (
    <Link to="/admin/questions" className={HEADER_BUTTON}>
      <ClipboardList size={16} aria-hidden="true" />
      {total} questionnaire{total > 1 ? 's' : ''} à créer ou réviser
    </Link>
  );
}
