import { supabase } from './supabase';
import { GroupeQuestion } from '../types';

export interface Version {
  id: string;
  poste: string;
  numero: number;
  statut: 'brouillon' | 'publie' | 'archive';
  origine: 'initial' | 'manuel' | 'ia';
  base_id: string | null;
  synthese: string | null;
  sources: { titre: string; url: string }[];
  cree_le: string;
  publie_le: string | null;
  createur: { nom: string } | null;
  publieur: { nom: string } | null;
}

export interface QuestionVersion {
  id: string;
  questionnaire_id: string;
  profil: string;
  groupe: GroupeQuestion;
  question: string;
  categorie_ia: boolean;
  coefficient: number;
  ordre: number;
  actif: boolean;
  reference: string;
  motif: string | null;
}

export async function listerVersions(): Promise<Version[]> {
  const { data, error } = await supabase
    .from('questionnaires')
    .select('*, createur:managers!questionnaires_cree_par_fkey(nom), publieur:managers!questionnaires_publie_par_fkey(nom)')
    .order('numero', { ascending: false });
  if (error) throw error;
  return data as unknown as Version[];
}

// Un questionnaire publié doit être revu chaque année
export function aReviser(v: Version, maintenant = new Date()): boolean {
  if (v.statut !== 'publie' || !v.publie_le) return false;
  const echeance = new Date(v.publie_le);
  echeance.setFullYear(echeance.getFullYear() + 1);
  return echeance <= maintenant;
}

export function etatPostes(codes: string[], versions: Version[]) {
  const publie = (poste: string) => versions.find((v) => v.poste === poste && v.statut === 'publie');
  return {
    sansQuestionnaire: codes.filter((c) => !publie(c)),
    aReviser: codes.filter((c) => {
      const v = publie(c);
      return v !== undefined && aReviser(v);
    }),
  };
}

export interface Changement {
  type: 'nouvelle' | 'modifiee' | 'retiree';
  avant?: QuestionVersion;
  apres?: QuestionVersion;
}

const identiques = (a: QuestionVersion, b: QuestionVersion) =>
  a.question === b.question && a.categorie_ia === b.categorie_ia && a.groupe === b.groupe;

// Différences entre une version et sa version de base ; une question désactivée compte comme retirée
export function comparerVersions(avant: QuestionVersion[], apres: QuestionVersion[]): Changement[] {
  const anciennes = new Map(avant.filter((q) => q.actif).map((q) => [q.reference, q]));
  const changements: Changement[] = [];
  for (const q of apres.filter((x) => x.actif)) {
    const ancienne = anciennes.get(q.reference);
    anciennes.delete(q.reference);
    if (!ancienne) changements.push({ type: 'nouvelle', apres: q });
    else if (!identiques(ancienne, q)) changements.push({ type: 'modifiee', avant: ancienne, apres: q });
  }
  anciennes.forEach((q) => changements.push({ type: 'retiree', avant: q }));
  return changements;
}
