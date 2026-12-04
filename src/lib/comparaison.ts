import { GroupeQuestion, Reponse } from '../types';

export interface Ligne {
  groupe: GroupeQuestion | 'total';
  communes: number;
  autoAvant: number | null;
  autoApres: number | null;
  managerAvant: number | null;
  managerApres: number | null;
}

type Cle = (r: Reponse) => string;

const moyenne = (notes: (number | undefined)[]) => {
  const valides = notes.filter((n): n is number => typeof n === 'number' && n >= 1);
  return valides.length ? (valides.reduce((a, b) => a + b, 0) / valides.length) * 20 : null;
};

/**
 * Compare deux évaluations sur les seules questions présentes dans les deux.
 * `cle` identifie une même question d'une version du questionnaire à l'autre.
 */
export function comparerEvaluations(avant: Reponse[], apres: Reponse[], cle: Cle): Ligne[] {
  const anciennes = new Map(avant.map((r) => [cle(r), r]));
  const paires = apres.flatMap((r) => {
    const a = anciennes.get(cle(r));
    // Une note n'est comparée que si la question a été notée les deux fois
    return a && a.noteCollaborateur >= 1 && r.noteCollaborateur >= 1 ? [[a, r] as const] : [];
  });

  const ligne = (groupe: Ligne['groupe']): Ligne => {
    const p = paires.filter(([, r]) => groupe === 'total' || r.groupe === groupe);
    const notees = p.filter(([a, r]) => a.noteManager && r.noteManager);
    return {
      groupe,
      communes: p.length,
      autoAvant: moyenne(p.map(([a]) => a.noteCollaborateur)),
      autoApres: moyenne(p.map(([, r]) => r.noteCollaborateur)),
      managerAvant: moyenne(notees.map(([a]) => a.noteManager)),
      managerApres: moyenne(notees.map(([, r]) => r.noteManager)),
    };
  };

  return (['soft_skills', 'hard_skills', 'performance_projet', 'total'] as const).map(ligne);
}
