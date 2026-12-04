import { StatutEvaluation } from '../types';

export const STATUT_AFFICHE: Record<StatutEvaluation, { label: string; variant: 'default' | 'info' | 'success' }> = {
  brouillon: { label: 'Brouillon', variant: 'default' },
  soumise: { label: 'À évaluer', variant: 'info' },
  validee: { label: 'Validée', variant: 'success' },
};

// Une évaluation notée par un manager est considérée comme validée, quel que soit son statut
export const statutEffectif = (statut: StatutEvaluation, aEteNotee: boolean): StatutEvaluation =>
  aEteNotee ? 'validee' : statut;
