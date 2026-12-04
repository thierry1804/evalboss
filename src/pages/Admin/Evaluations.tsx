import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { Card } from '../../components/ui/Card';
import { AdminLayout } from '../../components/AdminLayout';
import { SURFACE } from '../../components/PageHeader';
import { STATUT_AFFICHE, statutEffectif } from '../../lib/statut';
import { FormInput, FormSelect } from '../../components/forms';
import { Badge } from '../../components/ui/Badge';
import { PROFIL_LABELS, NIVEAU_IA_LABELS, StatutEvaluation } from '../../types';
import { formatDateTime } from '../../lib/utils';
import { Search, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';

interface EvaluationListItem {
  id: string;
  matricule: string;
  nom: string;
  prenom: string;
  poste: string;
  statut: StatutEvaluation;
  created_at: string;
  scores: {
    autoEvaluation: {
      total: number;
      competencesIA: number;
      niveauIA: string;
    };
    manager?: {
      total: number;
      competencesIA: number;
      niveauIA: string;
    };
  };
}

export function Evaluations() {
  const navigate = useNavigate();
  const [evaluations, setEvaluations] = useState<EvaluationListItem[]>([]);
  const [filteredEvaluations, setFilteredEvaluations] = useState<EvaluationListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const statut = searchParams.get('statut') ?? '';
  const [filters, setFilters] = useState({
    poste: '',
    niveauIA: '',
  });
  const [sortConfig, setSortConfig] = useState<{
    key: string | null;
    direction: 'asc' | 'desc';
  }>({
    key: 'date',
    direction: 'desc',
  });

  useEffect(() => {
    loadEvaluations();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [evaluations, searchTerm, statut, filters, sortConfig]);

  const loadEvaluations = async () => {
    setIsLoading(true);
    try {
      // Charger les évaluations avec une jointure pour récupérer les scores manager
      const { data: evaluationsData, error: evaluationsError } = await supabase
        .from('evaluations')
        .select('*')
        .order('created_at', { ascending: false });

      if (evaluationsError) throw evaluationsError;

      // Charger les scores manager depuis evaluations_manager
      const { data: managerData, error: managerError } = await supabase
        .from('evaluations_manager')
        .select('evaluation_id, scores_manager')
        .not('scores_manager', 'is', null);

      if (managerError) {
        console.warn('Erreur lors du chargement des scores manager:', managerError);
      }

      // Créer un map des scores manager par evaluation_id
      const managerScoresMap = new Map<string, any>();
      if (managerData) {
        managerData.forEach((item) => {
          if (item.scores_manager && Object.keys(item.scores_manager as object).length > 0) {
            managerScoresMap.set(item.evaluation_id, item.scores_manager);
          }
        });
      }

      // Fusionner les données
      const evaluationsWithManagerScores = (evaluationsData || []).map((evaluation) => {
        const managerScores = managerScoresMap.get(evaluation.id);
        
        // Utiliser les scores manager depuis evaluations_manager s'ils existent,
        // sinon utiliser ceux de evaluations.scores.manager
        const scores = evaluation.scores || {};
        if (managerScores) {
          return {
            ...evaluation,
            scores: {
              ...scores,
              manager: managerScores,
            },
          };
        }
        return evaluation;
      });

      setEvaluations(evaluationsWithManagerScores);
    } catch (error: any) {
      console.error('Erreur lors du chargement:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const statutDe = (e: EvaluationListItem) => statutEffectif(e.statut, Boolean(e.scores?.manager));

  const applyFilters = () => {
    let filtered = [...evaluations];

    // Recherche par nom/matricule
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (e) =>
          e.nom.toLowerCase().includes(term) ||
          e.prenom.toLowerCase().includes(term) ||
          e.matricule.toLowerCase().includes(term)
      );
    }

    // Filtre par poste
    if (filters.poste) {
      filtered = filtered.filter((e) => e.poste === filters.poste);
    }

    // Filtre par statut
    if (statut) {
      filtered = filtered.filter((e) => statutDe(e) === statut);
    }

    // Filtre par niveau IA
    if (filters.niveauIA) {
      filtered = filtered.filter(
        (e) => e.scores?.autoEvaluation?.niveauIA === filters.niveauIA
      );
    }

    // Tri
    if (sortConfig.key) {
      filtered.sort((a, b) => {
        let aValue: any;
        let bValue: any;

        switch (sortConfig.key) {
          case 'collaborateur':
            aValue = `${a.prenom} ${a.nom}`.toLowerCase();
            bValue = `${b.prenom} ${b.nom}`.toLowerCase();
            break;
          case 'poste':
            aValue = PROFIL_LABELS[a.poste as keyof typeof PROFIL_LABELS];
            bValue = PROFIL_LABELS[b.poste as keyof typeof PROFIL_LABELS];
            break;
          case 'date':
            aValue = new Date(a.created_at).getTime();
            bValue = new Date(b.created_at).getTime();
            break;
          case 'statut':
            aValue = statutDe(a);
            bValue = statutDe(b);
            break;
          case 'score':
            aValue = a.scores?.autoEvaluation?.total ?? 0;
            bValue = b.scores?.autoEvaluation?.total ?? 0;
            break;
          case 'scoreIA':
            aValue = a.scores?.autoEvaluation?.competencesIA ?? 0;
            bValue = b.scores?.autoEvaluation?.competencesIA ?? 0;
            break;
          case 'scoreManager':
            aValue = a.scores?.manager?.total ?? -1; // -1 pour mettre "Non revue" en dernier
            bValue = b.scores?.manager?.total ?? -1;
            break;
          default:
            return 0;
        }

        if (aValue < bValue) {
          return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
      });
    }

    setFilteredEvaluations(filtered);
  };

  const getSortIcon = (columnKey: string) => {
    if (sortConfig.key !== columnKey) {
      return <ArrowUpDown size={14} className="ml-1 text-gray-400" />;
    }
    return sortConfig.direction === 'asc' ? (
      <ArrowUp size={14} className="ml-1 text-primary-600" />
    ) : (
      <ArrowDown size={14} className="ml-1 text-primary-600" />
    );
  };

  const posteOptions = [
    { value: '', label: 'Tous les postes' },
    ...Object.entries(PROFIL_LABELS).map(([value, label]) => ({ value, label })),
  ];

  const niveauIAOptions = [
    { value: '', label: 'Tous les niveaux' },
    ...Object.entries(NIVEAU_IA_LABELS).map(([value, label]) => ({ value, label })),
  ];

  const onglets = [
    { value: '', label: 'Toutes' },
    { value: 'brouillon', label: 'Brouillons' },
    { value: 'soumise', label: 'À évaluer' },
    { value: 'validee', label: 'Validées' },
  ];

  const columns = [
    { key: 'collaborateur', label: 'Collaborateur' },
    { key: 'poste', label: 'Poste' },
    { key: 'date', label: 'Date' },
    { key: 'statut', label: 'Statut' },
    { key: 'score', label: 'Score' },
    { key: 'scoreIA', label: 'Score IA' },
    { key: 'scoreManager', label: 'Score manager' },
  ];

  const filtresActifs = Boolean(searchTerm || statut || filters.poste || filters.niveauIA);

  const reinitialiser = () => {
    setSearchTerm('');
    setFilters({ poste: '', niveauIA: '' });
    setSearchParams({});
  };

  const ouvrir = (id: string) => navigate(`/admin/evaluations/${id}`);

  const pourcentage = (valeur?: number) => (valeur === undefined ? 'N/A' : `${valeur.toFixed(1)}%`);

  const niveau = (code?: string) =>
    code ? <Badge variant="ia">{NIVEAU_IA_LABELS[code as keyof typeof NIVEAU_IA_LABELS]}</Badge> : null;

  const badgeStatut = (e: EvaluationListItem) => {
    const { label, variant } = STATUT_AFFICHE[statutDe(e)];
    return <Badge variant={variant}>{label}</Badge>;
  };

  return (
    <AdminLayout
      title="Évaluations"
      subtitle={
        <p>
          {filteredEvaluations.length} sur {evaluations.length} évaluation{evaluations.length > 1 ? 's' : ''}
        </p>
      }
    >
      {/* Filtres */}
      <Card className={`mb-6 p-4 ${SURFACE}`}>
        <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1">
          {onglets.map((onglet) => {
            const total = onglet.value
              ? evaluations.filter((e) => statutDe(e) === onglet.value).length
              : evaluations.length;
            const actif = statut === onglet.value;
            return (
              <button
                key={onglet.label}
                type="button"
                aria-pressed={actif}
                onClick={() => setSearchParams(onglet.value ? { statut: onglet.value } : {}, { replace: true })}
                className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition-all ${
                  actif ? 'bg-white text-primary-700 shadow' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {onglet.label} <span className="font-normal text-gray-500">{total}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_14rem_12rem]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 text-gray-400" size={18} aria-hidden="true" />
            <FormInput
              aria-label="Rechercher"
              placeholder="Rechercher par nom ou matricule..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <FormSelect
            aria-label="Poste"
            value={filters.poste}
            onChange={(e) => setFilters({ ...filters, poste: e.target.value })}
            options={posteOptions}
          />
          <FormSelect
            aria-label="Niveau IA"
            value={filters.niveauIA}
            onChange={(e) => setFilters({ ...filters, niveauIA: e.target.value })}
            options={niveauIAOptions}
          />
        </div>

        {filtresActifs && (
          <button type="button" onClick={reinitialiser} className="mt-3 text-sm font-medium text-primary-700 hover:underline">
            Réinitialiser les filtres
          </button>
        )}
      </Card>

      {isLoading ? (
        <Card className={`py-12 text-center ${SURFACE}`}>
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-b-2 border-primary-600" />
          <p className="text-gray-600">Chargement des évaluations...</p>
        </Card>
      ) : filteredEvaluations.length === 0 ? (
        <Card className={`py-12 text-center ${SURFACE}`}>
          <p className="text-gray-600">Aucune évaluation trouvée</p>
        </Card>
      ) : (
        <>
          {/* Mobile et tablette : cartes */}
          <ul className="space-y-3 lg:hidden">
            {filteredEvaluations.map((evaluation) => (
              <li key={evaluation.id}>
                <button
                  type="button"
                  onClick={() => ouvrir(evaluation.id)}
                  className={`w-full bg-white p-4 text-left ${SURFACE}`}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span>
                      <span className="block font-semibold text-gray-900">
                        {evaluation.prenom} {evaluation.nom}
                      </span>
                      <span className="block text-sm text-gray-500">
                        {evaluation.matricule} · {PROFIL_LABELS[evaluation.poste as keyof typeof PROFIL_LABELS]}
                      </span>
                    </span>
                    {badgeStatut(evaluation)}
                  </span>
                  <span className="mt-3 grid grid-cols-3 gap-2 text-sm">
                    <span>
                      <span className="block text-xs text-gray-500">Score</span>
                      {pourcentage(evaluation.scores?.autoEvaluation?.total)}
                    </span>
                    <span>
                      <span className="block text-xs text-gray-500">Score IA</span>
                      {pourcentage(evaluation.scores?.autoEvaluation?.competencesIA)}
                    </span>
                    <span>
                      <span className="block text-xs text-gray-500">Manager</span>
                      {evaluation.scores?.manager ? pourcentage(evaluation.scores.manager.total) : 'Non revue'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {/* Ordinateur : tableau */}
          <div className={`hidden overflow-x-auto bg-white lg:block ${SURFACE}`}>
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {columns.map((column) => (
                    <th key={column.key} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                      <button type="button" onClick={() => handleSort(column.key)} className="flex items-center uppercase hover:text-gray-900">
                        {column.label}
                        {getSortIcon(column.key)}
                      </button>
                    </th>
                  ))}
                  <th className="px-4 py-3">
                    <span className="sr-only">Ouvrir</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredEvaluations.map((evaluation) => (
                  <tr key={evaluation.id} onClick={() => ouvrir(evaluation.id)} className="cursor-pointer hover:bg-primary-50">
                    <td className="px-4 py-3">
                      <div className="text-sm font-semibold text-gray-900">
                        {evaluation.prenom} {evaluation.nom}
                      </div>
                      <div className="text-sm text-gray-500">{evaluation.matricule}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {PROFIL_LABELS[evaluation.poste as keyof typeof PROFIL_LABELS]}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">{formatDateTime(evaluation.created_at)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{badgeStatut(evaluation)}</td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">
                      {pourcentage(evaluation.scores?.autoEvaluation?.total)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm text-gray-900">{pourcentage(evaluation.scores?.autoEvaluation?.competencesIA)}</div>
                      {niveau(evaluation.scores?.autoEvaluation?.niveauIA)}
                    </td>
                    <td className="px-4 py-3">
                      {evaluation.scores?.manager ? (
                        <>
                          <div className="text-sm font-medium text-gray-900">{pourcentage(evaluation.scores.manager.total)}</div>
                          <div className="text-xs text-gray-500">IA : {pourcentage(evaluation.scores.manager.competencesIA)}</div>
                        </>
                      ) : (
                        <span className="text-sm text-gray-400">Non revue</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        aria-label={`Ouvrir l'évaluation de ${evaluation.prenom} ${evaluation.nom}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          ouvrir(evaluation.id);
                        }}
                        className="rounded-lg p-2 text-gray-400 hover:bg-white hover:text-primary-700"
                      >
                        <ChevronRight size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminLayout>
  );
}
