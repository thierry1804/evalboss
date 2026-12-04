import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { QuestionCard } from '../components/QuestionCard';
import { ProgressBar } from '../components/ProgressBar';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useEvaluationStore } from '../store/evaluationStore';
import { useAutoSave } from '../hooks/useAutoSave';
import { GROUPE_LABELS, PROFIL_LABELS, GroupeQuestion } from '../types';
import { PageHeader, SURFACE } from '../components/PageHeader';
import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';

export function Questionnaire() {
  const { evaluationId } = useParams<{ evaluationId: string }>();
  const navigate = useNavigate();

  const currentEvaluation = useEvaluationStore((state) => state.currentEvaluation);
  const loadEvaluation = useEvaluationStore((state) => state.loadEvaluation);
  const saveReponse = useEvaluationStore((state) => state.saveReponse);
  const isLoading = useEvaluationStore((state) => state.isLoading);

  // Sauvegarde automatique toutes les 30 secondes
  useAutoSave();

  const [currentGroupe, setCurrentGroupe] = useState<GroupeQuestion>('soft_skills');
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  useEffect(() => {
    if (evaluationId && !currentEvaluation) {
      loadEvaluation(evaluationId);
    }
  }, [evaluationId, currentEvaluation, loadEvaluation]);

  if (isLoading || !currentEvaluation) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4" />
          <p className="text-gray-600">Chargement de l'évaluation...</p>
        </div>
      </div>
    );
  }

  const groupes: GroupeQuestion[] = ['soft_skills', 'hard_skills', 'performance_projet'];
  const isSubmitted = currentEvaluation.statut === 'soumise' || currentEvaluation.statut === 'validee';

  const questionsDuGroupe = currentEvaluation.reponses.filter(
    (r) => r.groupe === currentGroupe
  );

  const handleNoteChange = (reponseId: string, note: number) => {
    if (isSubmitted) return;
    const reponse = currentEvaluation.reponses.find((r) => r.id === reponseId);
    if (reponse) {
      saveReponse(reponse.questionId, note, undefined, reponseId);
    }
  };

  const handleCommentaireChange = (reponseId: string, commentaire: string) => {
    if (isSubmitted) return;
    const reponse = currentEvaluation.reponses.find((r) => r.id === reponseId);
    if (reponse) {
      saveReponse(reponse.questionId, reponse.noteCollaborateur, commentaire, reponseId);
    }
  };


  const handleGoToResults = () => {
    // Vérifier que toutes les questions sont répondues
    const allAnswered = currentEvaluation.reponses.every(
      (r) => r.noteCollaborateur >= 1 && r.noteCollaborateur <= 5
    );

    if (!allAnswered) {
      setShowConfirmModal(true);
      return;
    }

    navigate(`/resultats/${currentEvaluation.id}`);
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      <PageHeader
        title="Questionnaire d'auto-évaluation"
        subtitle={
          <p>
            {currentEvaluation.collaborateur.prenom} {currentEvaluation.collaborateur.nom} ·{' '}
            {PROFIL_LABELS[currentEvaluation.collaborateur.poste]}
          </p>
        }
      />

      {/* Progression et onglets fixes */}
      <div className="sticky top-0 z-10 -mt-10 px-4 pt-2 sm:px-6 lg:px-8">
        <div className={`mx-auto max-w-4xl bg-white p-4 shadow-lg shadow-gray-200/60 ${SURFACE}`}>
          <ProgressBar reponses={currentEvaluation.reponses} />

          <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-gray-100 p-1">
            {groupes.map((groupe) => {
              const reponses = currentEvaluation.reponses.filter((r) => r.groupe === groupe);
              const notees = reponses.filter((r) => r.noteCollaborateur >= 1).length;
              const actif = groupe === currentGroupe;
              return (
                <button
                  key={groupe}
                  type="button"
                  aria-pressed={actif}
                  onClick={() => {
                    setCurrentGroupe(groupe);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`rounded-lg px-2 py-2 text-xs font-semibold transition-all sm:text-sm ${
                    actif ? 'bg-white text-primary-700 shadow' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <span className="block">{GROUPE_LABELS[groupe]}</span>
                  <span className="block text-xs font-normal text-gray-500">
                    {notees}/{reponses.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <main className="mx-auto mt-6 max-w-4xl px-4 sm:px-6 lg:px-0">
        {isSubmitted && (
          <div role="status" className="mb-4 flex gap-3 rounded-xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
            <Lock size={18} className="shrink-0" aria-hidden="true" />
            <span>Cette évaluation a été soumise et ne peut plus être modifiée.</span>
          </div>
        )}

        {/* Liste des questions du groupe */}
        <div className="space-y-4">
          {questionsDuGroupe.map((reponse) => (
            <QuestionCard
              key={reponse.id}
              reponse={reponse}
              onNoteChange={(note) => handleNoteChange(reponse.id, note)}
              onCommentaireChange={(commentaire) =>
                handleCommentaireChange(reponse.id, commentaire)
              }
              disabled={isSubmitted}
            />
          ))}
        </div>

        {/* Actions en bas */}
        <div className="mt-8 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Button variant="ghost" onClick={() => navigate('/')}>
            <ArrowLeft size={16} className="mr-2" />
            Retour à l'accueil
          </Button>
          <Button variant="primary" size="lg" onClick={handleGoToResults} className="rounded-xl shadow-lg shadow-primary-600/25">
            Passer aux résultats
            <ArrowRight size={16} className="ml-2" />
          </Button>
        </div>

        {/* Modal de confirmation si toutes les questions ne sont pas répondues */}
        {showConfirmModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 px-4">
            <Card className="max-w-md rounded-2xl shadow-xl">
              <h3 className="text-lg font-semibold mb-4">
                Questions non complétées
              </h3>
              <p className="text-gray-600 mb-4">
                Certaines questions n'ont pas été notées. Souhaitez-vous tout de même
                continuer vers les résultats ?
              </p>
              <div className="flex flex-wrap justify-end gap-3">
                <Button variant="ghost" onClick={() => setShowConfirmModal(false)}>
                  Continuer l'évaluation
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    setShowConfirmModal(false);
                    navigate(`/resultats/${currentEvaluation.id}`);
                  }}
                >
                  Voir les résultats
                </Button>
              </div>
            </Card>
          </div>
        )}

        {!isSubmitted && (
          <div className="mt-6 text-center text-sm text-gray-500">
            <p>Vos réponses sont sauvegardées automatiquement toutes les 30 secondes.</p>
          </div>
        )}
      </main>
    </div>
  );
}

