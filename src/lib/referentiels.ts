import { supabase } from './supabase';
import { PROFIL_LABELS, NIVEAU_SENIORITE_LABELS, OUTILS_IA_PAR_POSTE } from '../types';

export interface Poste {
  code: string;
  libelle: string;
  outils_ia: string[];
  actif: boolean;
  ordre: number;
}

export interface Niveau {
  code: string;
  libelle: string;
  actif: boolean;
  ordre: number;
}

let postes: Poste[] = [];
let niveaux: Niveau[] = [];

// Alimente les libellés utilisés dans toute l'application
export async function chargerReferentiels() {
  const { data, error } = await supabase.rpc('referentiels_publics');
  if (error) {
    console.error('Erreur lors du chargement des référentiels:', error);
    return;
  }
  postes = data.postes;
  niveaux = data.niveaux;
  postes.forEach((p) => {
    PROFIL_LABELS[p.code] = p.libelle;
    OUTILS_IA_PAR_POSTE[p.code] = p.outils_ia;
  });
  niveaux.forEach((n) => {
    NIVEAU_SENIORITE_LABELS[n.code] = n.libelle;
  });
}

// Code technique d'un poste ou d'un niveau, dérivé de son libellé
export const enCode = (libelle: string) =>
  libelle.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

const options = (liste: { code: string; libelle: string; actif: boolean }[]) =>
  liste.filter((x) => x.actif).map((x) => ({ value: x.code, label: x.libelle }));

export const optionsPostes = () => options(postes);
export const optionsNiveaux = () => options(niveaux);
