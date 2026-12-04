import { Evaluation, ScoreDetail, Reponse } from '../types';
import { api } from './api';

// Interface pour les réponses de l'IA (sans dateGeneration)
export interface GeminiAnalyse {
  pointsForts: string[];
  axesAmelioration: string[];
  recommandationsPrioritaires: string[];
  planProgression: string[];
  analyseDetaillee: string;
}

const enCours = new Map<string, Promise<GeminiAnalyse | null>>();

/**
 * Demande l'analyse au serveur (la clé d'API n'est jamais exposée au navigateur).
 * Retourne null si l'IA est désactivée ou indisponible.
 */
export function generateGeminiAnalyse(evaluation: Evaluation, _scores: ScoreDetail): Promise<GeminiAnalyse | null> {
  const id = evaluation.id;
  let demande = enCours.get(id);
  if (!demande) {
    demande = api<{ analyse: GeminiAnalyse | null }>('/ia/analyse', 'POST', { evaluationId: id })
      .then((r) => r.analyse)
      .catch((error) => {
        console.warn('Analyse IA indisponible:', error.message);
        return null;
      })
      .finally(() => enCours.delete(id));
    enCours.set(id, demande);
  }
  return demande;
}

/**
 * Suggestion de commentaire manager (réservée aux comptes connectés)
 */
export async function generateManagerCommentSuggestion(
  evaluation: Evaluation,
  _scoresAuto: ScoreDetail,
  managerReponses: Reponse[],
  _scoresManager: ScoreDetail | null,
  commentaireManagerExistant?: string
): Promise<string | null> {
  const { commentaire } = await api<{ commentaire: string }>('/ia/commentaire', 'POST', {
    evaluationId: evaluation.id,
    reponses: managerReponses.map(({ id, noteManager, commentaireManager }) => ({ id, noteManager, commentaireManager })),
    existant: commentaireManagerExistant,
  });
  return commentaire || null;
}
