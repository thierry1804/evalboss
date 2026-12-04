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

export interface QuestionConnue {
  id: string;
  question: string;
  reference: string;
  questionnaire_id: string;
}

/**
 * Clé d'une question d'une version ou d'un poste à l'autre : deux questions sont
 * la même compétence si elles partagent leur référence ou exactement leur texte.
 * Deux références présentes dans un même questionnaire restent toujours distinctes.
 */
export function cleQuestions(questions: QuestionConnue[]): Cle {
  const parent = new Map<string, string>();
  const racine = (x: string): string => {
    const p = parent.get(x);
    if (p === undefined) return x;
    const r = racine(p);
    parent.set(x, r);
    return r;
  };
  const parId = new Map<string, string>();
  const versions = new Map<string, Set<string>>();
  questions.forEach((q) => {
    const ref = `ref:${q.reference}`;
    versions.set(ref, (versions.get(ref) ?? new Set()).add(q.questionnaire_id));
    parId.set(q.id, ref);
  });
  questions.forEach((q) => {
    const a = racine(`ref:${q.reference}`);
    const b = racine(`texte:${q.question}`);
    const va = versions.get(a) ?? new Set<string>();
    const vb = versions.get(b) ?? new Set<string>();
    if (a === b || [...va].some((v) => vb.has(v))) return;
    parent.set(a, b);
    versions.set(b, new Set([...va, ...vb]));
  });
  return (r) => racine(parId.get(r.questionId) ?? `texte:${r.question}`);
}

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
