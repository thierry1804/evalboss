import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { Card } from '../../components/ui/Card';
import { AdminLayout, HEADER_BUTTON } from '../../components/AdminLayout';
import { AlerteQuestionnaires } from '../../components/AlerteQuestionnaires';
import { SURFACE } from '../../components/PageHeader';
import { BarChartComponent } from '../../components/charts/BarChart';
import { PROFIL_LABELS, NIVEAU_IA_LABELS } from '../../types';
import { Users, FileText, CheckCircle, Clock, Sparkles, ArrowRight } from 'lucide-react';

interface Stats {
  totalEvaluations: number;
  brouillons: number;
  soumises: number;
  validees: number;
  scoresMoyens: {
    total: number;
    softSkills: number;
    hardSkills: number;
    performanceProjet: number;
    competencesIA: number;
  };
  scoresParProfil: Record<string, number>;
  scoresIAParProfil: Record<string, number>;
  niveauxIA: Record<string, number>;
}

export function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase.from('evaluations').select('*');

      if (error) throw error;

      if (data) {
        const evaluations = data as any[];

        // Charger les évaluations manager pour déterminer quelles évaluations sont validées
        const { data: managerEvaluations, error: managerError } = await supabase
          .from('evaluations_manager')
          .select('evaluation_id, scores_manager')
          .not('scores_manager', 'is', null);

        if (managerError) {
          console.warn('Erreur lors du chargement des évaluations manager:', managerError);
        }

        // Créer un Set des IDs d'évaluations qui ont une évaluation manager
        const validatedEvaluationIds = new Set<string>();
        if (managerEvaluations) {
          managerEvaluations.forEach((me) => {
            // Vérifier que l'évaluation manager a des scores (pas vide)
            if (me.scores_manager && Object.keys(me.scores_manager as object).length > 0) {
              validatedEvaluationIds.add(me.evaluation_id);
            }
          });
        }

        const totalEvaluations = evaluations.length;
        const brouillons = evaluations.filter((e) => e.statut === 'brouillon').length;
        // À évaluer : soumises et pas encore notées par un manager
        const soumises = evaluations.filter(
          (e) => e.statut === 'soumise' && !validatedEvaluationIds.has(e.id)
        ).length;
        // Compter comme validées : celles avec statut "validee" OU celles qui ont une évaluation manager
        const validees = evaluations.filter(
          (e) => e.statut === 'validee' || validatedEvaluationIds.has(e.id)
        ).length;

        // Calculer les scores moyens
        const scoresMoyens = {
          total: 0,
          softSkills: 0,
          hardSkills: 0,
          performanceProjet: 0,
          competencesIA: 0,
        };

        const scoresParProfil: Record<string, { total: number; count: number }> = {};
        const scoresIAParProfil: Record<string, { total: number; count: number }> = {};
        const niveauxIA: Record<string, number> = {};

        evaluations.forEach((e) => {
          const scores = e.scores?.autoEvaluation;
          if (scores) {
            scoresMoyens.total += scores.total || 0;
            scoresMoyens.softSkills += scores.softSkills || 0;
            scoresMoyens.hardSkills += scores.hardSkills || 0;
            scoresMoyens.performanceProjet += scores.performanceProjet || 0;
            scoresMoyens.competencesIA += scores.competencesIA || 0;

            const poste = e.poste;
            if (!scoresParProfil[poste]) {
              scoresParProfil[poste] = { total: 0, count: 0 };
            }
            scoresParProfil[poste].total += scores.total || 0;
            scoresParProfil[poste].count += 1;

            if (!scoresIAParProfil[poste]) {
              scoresIAParProfil[poste] = { total: 0, count: 0 };
            }
            scoresIAParProfil[poste].total += scores.competencesIA || 0;
            scoresIAParProfil[poste].count += 1;

            const niveauIA = scores.niveauIA;
            niveauxIA[niveauIA] = (niveauxIA[niveauIA] || 0) + 1;
          }
        });

        const count = evaluations.filter((e) => e.scores?.autoEvaluation).length;
        if (count > 0) {
          scoresMoyens.total = scoresMoyens.total / count;
          scoresMoyens.softSkills = scoresMoyens.softSkills / count;
          scoresMoyens.hardSkills = scoresMoyens.hardSkills / count;
          scoresMoyens.performanceProjet = scoresMoyens.performanceProjet / count;
          scoresMoyens.competencesIA = scoresMoyens.competencesIA / count;
        }

        // Calculer les moyennes par profil
        const scoresParProfilMoyens: Record<string, number> = {};
        Object.entries(scoresParProfil).forEach(([profil, data]) => {
          scoresParProfilMoyens[profil] = data.count > 0 ? data.total / data.count : 0;
        });

        const scoresIAParProfilMoyens: Record<string, number> = {};
        Object.entries(scoresIAParProfil).forEach(([profil, data]) => {
          scoresIAParProfilMoyens[profil] = data.count > 0 ? data.total / data.count : 0;
        });

        setStats({
          totalEvaluations,
          brouillons,
          soumises,
          validees,
          scoresMoyens,
          scoresParProfil: scoresParProfilMoyens,
          scoresIAParProfil: scoresIAParProfilMoyens,
          niveauxIA,
        });
      }
    } catch (error: any) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading || !stats) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4" />
          <p className="text-gray-600">Chargement du dashboard...</p>
        </div>
      </div>
    );
  }

  // Données pour le graphique des scores moyens
  const barDataScores = [
    { name: 'Soft Skills', value: stats.scoresMoyens.softSkills },
    { name: 'Hard Skills', value: stats.scoresMoyens.hardSkills },
    { name: 'Performance Projet', value: stats.scoresMoyens.performanceProjet },
    { name: 'Compétences IA', value: stats.scoresMoyens.competencesIA },
  ];

  // Calculer les moyennes originales (sur 5) pour affichage avec coefficient
  const moyenneSoftSkills = stats.scoresMoyens.softSkills / 20;
  const moyenneHardSkills = stats.scoresMoyens.hardSkills / 20;
  const moyennePerformanceProjet = stats.scoresMoyens.performanceProjet / 20;
  const moyenneIA = stats.scoresMoyens.competencesIA / 20;

  // Données pour le graphique des scores par profil
  const barDataProfil = Object.entries(stats.scoresParProfil).map(([profil, score]) => ({
    name: PROFIL_LABELS[profil as keyof typeof PROFIL_LABELS] || profil,
    value: score,
  }));

  // Données pour le graphique des scores IA par profil
  const barDataIAProfil = Object.entries(stats.scoresIAParProfil).map(([profil, score]) => ({
    name: PROFIL_LABELS[profil as keyof typeof PROFIL_LABELS] || profil,
    value: score,
  }));

  // Données pour la répartition des niveaux IA
  const barDataNiveauxIA = Object.entries(stats.niveauxIA).map(([niveau, count]) => ({
    name: NIVEAU_IA_LABELS[niveau as keyof typeof NIVEAU_IA_LABELS] || niveau,
    value: count,
  }));

  // Calculer la valeur maximale pour ajuster l'échelle du graphique des niveaux IA
  const maxNiveauIACount = barDataNiveauxIA.length > 0 
    ? Math.max(...barDataNiveauxIA.map(d => d.value))
    : 0;
  // Arrondir au multiple de 5 supérieur avec une marge de 20%
  const maxNiveauIAScale = maxNiveauIACount > 0 
    ? Math.ceil((maxNiveauIACount * 1.2) / 5) * 5
    : 10;

  const statCards = [
    { label: 'Total évaluations', value: stats.totalEvaluations, icon: Users, tone: 'bg-primary-50 text-primary-600', to: '/admin/evaluations' },
    { label: 'Brouillons', value: stats.brouillons, icon: Clock, tone: 'bg-yellow-50 text-yellow-600', to: '/admin/evaluations?statut=brouillon' },
    { label: 'À évaluer', value: stats.soumises, icon: FileText, tone: 'bg-blue-50 text-blue-600', to: '/admin/evaluations?statut=soumise' },
    { label: 'Validées', value: stats.validees, icon: CheckCircle, tone: 'bg-green-50 text-green-600', to: '/admin/evaluations?statut=validee' },
  ];

  const scoreCards = [
    { label: 'Score total', value: stats.scoresMoyens.total, detail: 'Moyenne globale', bar: 'bg-primary-600' },
    { label: 'Soft Skills', value: stats.scoresMoyens.softSkills, detail: `${moyenneSoftSkills.toFixed(1)}/5`, bar: 'bg-primary-600' },
    { label: 'Hard Skills', value: stats.scoresMoyens.hardSkills, detail: `${(moyenneHardSkills * 2).toFixed(1)}/10`, bar: 'bg-primary-600' },
    { label: 'Performance Projet', value: stats.scoresMoyens.performanceProjet, detail: `${(moyennePerformanceProjet * 2).toFixed(1)}/10`, bar: 'bg-primary-600' },
    { label: 'Compétences IA', value: stats.scoresMoyens.competencesIA, detail: `${(moyenneIA * 2).toFixed(1)}/10`, bar: 'bg-ia-purple' },
  ];

  const tauxSoumission = stats.totalEvaluations
    ? ((stats.totalEvaluations - stats.brouillons) / stats.totalEvaluations) * 100
    : 0;

  return (
    <AdminLayout
      title="Tableau de bord"
      subtitle={<p>Vue d'ensemble des évaluations</p>}
      actions={
        <>
          {stats.soumises > 0 && (
            <Link to="/admin/evaluations?statut=soumise" className={HEADER_BUTTON}>
              {stats.soumises} évaluation{stats.soumises > 1 ? 's' : ''} à évaluer
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )}
          <AlerteQuestionnaires />
        </>
      }
    >
      {/* Statistiques globales */}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {statCards.map(({ label, value, icon: Icon, tone, to }) => (
          <Link
            key={label}
            to={to}
            className={`${SURFACE} flex items-center gap-4 bg-white p-4 transition-all hover:-translate-y-0.5 hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:p-5`}
          >
            <span className={`hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl sm:flex ${tone}`}>
              <Icon size={22} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-2xl font-bold text-gray-900 sm:text-3xl">{value}</span>
              <span className="block text-sm text-gray-600">{label}</span>
            </span>
          </Link>
        ))}
      </div>

      {/* Scores moyens globaux */}
      <Card className={`mb-6 ${SURFACE}`}>
        <h3 className="mb-4 text-lg font-semibold">Scores moyens globaux</h3>
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
          {scoreCards.map((card) => (
            <div key={card.label} className="rounded-xl bg-gray-50 p-4">
              <div className="text-2xl font-bold text-gray-900">{card.value.toFixed(1)}%</div>
              <div className="text-sm text-gray-600">{card.label}</div>
              <div className="text-xs text-gray-500">{card.detail}</div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200">
                <div className={`h-full rounded-full ${card.bar}`} style={{ width: `${card.value}%` }} />
              </div>
            </div>
          ))}
        </div>
        <BarChartComponent data={barDataScores} title="Répartition des scores moyens" />
      </Card>

      {/* Graphiques par profil */}
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className={SURFACE}>
          <BarChartComponent data={barDataProfil} title="Scores moyens par profil" />
        </Card>
        <Card className={SURFACE}>
          <BarChartComponent data={barDataIAProfil} title="Scores IA moyens par profil" color="#8b5cf6" />
        </Card>
      </div>

        {/* Baromètre IA */}
        <Card className="mb-6 rounded-2xl border border-ia-purple/20 bg-gradient-to-r from-ia-purple/10 to-ia-cyan/10 shadow-sm">
          <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <Sparkles size={20} className="text-ia-purple" aria-hidden="true" />
            Baromètre Intelligence Artificielle
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="font-semibold text-gray-700 mb-4">Répartition des niveaux IA</h4>
              <BarChartComponent 
                data={barDataNiveauxIA} 
                title="" 
                color="#8b5cf6" 
                maxValue={maxNiveauIAScale}
              />
            </div>
            
            <div>
              <h4 className="font-semibold text-gray-700 mb-4">Scores IA par profil</h4>
              <div className="space-y-3">
                {Object.entries(stats.scoresIAParProfil)
                  .sort(([, a], [, b]) => b - a)
                  .map(([profil, score]) => (
                    <div key={profil}>
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-sm font-medium text-gray-700">
                          {PROFIL_LABELS[profil as keyof typeof PROFIL_LABELS] || profil}
                        </span>
                        <span className="text-sm font-bold text-ia-purple">{score.toFixed(1)}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-gradient-to-r from-ia-purple to-ia-cyan h-2 rounded-full"
                          style={{ width: `${score}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </Card>

        {/* Résumé */}
        <Card className={SURFACE}>
          <h3 className="text-lg font-semibold mb-4">Analyse globale</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="font-semibold text-gray-700 mb-2">Tendances</h4>
              <ul className="space-y-2 text-sm text-gray-600">
                <li>• Score moyen global : <strong>{stats.scoresMoyens.total.toFixed(1)}%</strong></li>
                <li>• Score IA moyen : <strong>{stats.scoresMoyens.competencesIA.toFixed(1)}%</strong></li>
                <li>• Taux de soumission : <strong>{tauxSoumission.toFixed(1)}%</strong></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-gray-700 mb-2">Actions recommandées</h4>
              <ul className="space-y-2 text-sm text-gray-600">
                {stats.brouillons > 0 && (
                  <li>• {stats.brouillons} évaluation(s) en brouillon à finaliser</li>
                )}
                {stats.scoresMoyens.competencesIA < 50 && (
                  <li>• Renforcer la formation IA (score moyen: {stats.scoresMoyens.competencesIA.toFixed(1)})</li>
                )}
                <li>• Analyser les écarts entre auto-évaluations et évaluations manager</li>
              </ul>
            </div>
          </div>
        </Card>
    </AdminLayout>
  );
}
