// Tarifs et positionnement des modèles Gemini, relevés sur https://ai.google.dev/gemini-api/docs/pricing
// Prix en dollars par million de jetons, offre payante standard, texte (invites de moins de 200 000 jetons).
// « performance » est un classement indicatif établi à partir des descriptions de Google, pas une mesure.
export const RELEVE_LE = '2026-12-04';

const flash = (date) => (date < new Date('2027-01-01T00:00:00Z') ? { entree: 0.75, sortie: 3.75 } : { entree: 1.5, sortie: 7.5 });
const fixe = (entree, sortie) => () => ({ entree, sortie });

const CATALOGUE = {
  'gemini-4-carbon': { prix: fixe(4, 20), performance: 'Très élevée', usage: 'Raisonnement le plus poussé', gratuit: false },
  'gemini-4-neon': { prix: fixe(3, 15), performance: 'Très élevée', usage: 'Haut niveau et réponses rapides', gratuit: false },
  'gemini-4-argon': { prix: fixe(4, 20), performance: 'Très élevée', usage: 'Obsolète : redirigé vers gemini-4-carbon à partir du 15/12/2026', gratuit: false },
  'gemini-4-hydrogen': { prix: fixe(1.5, 7.5), performance: 'Élevée', usage: 'Polyvalent, rapide et efficace', gratuit: true },
  'gemini-3.8-flash': { prix: flash, performance: 'Élevée', usage: 'Modèle Flash le plus avancé', gratuit: true },
  'gemini-3.6-flash': { prix: flash, performance: 'Élevée', usage: 'Flash de génération précédente', gratuit: true },
  'gemini-3.1-pro-preview': { prix: fixe(2, 12), performance: 'Élevée', usage: 'Modèle Pro en préversion', gratuit: false },
  'gemini-3-flash-preview': { prix: fixe(0.5, 3), performance: 'Bonne', usage: 'Bon rapport qualité / prix (préversion)', gratuit: true },
  'gemini-3.5-flash-lite': { prix: fixe(0.3, 2.5), performance: 'Standard', usage: 'Économique, traitements simples en volume', gratuit: true },
  'gemini-3.1-flash-lite': { prix: fixe(0.25, 1.5), performance: 'Standard', usage: 'Très économique', gratuit: true },
  'gemini-2.5-flash-lite': { prix: fixe(0.1, 0.4), performance: 'Standard', usage: 'Le moins cher ; réservé aux anciens utilisateurs de la gamme 2.5', gratuit: true },
  'gemini-2.5-pro': { usage: 'Obsolète : redirigé vers gemini-3.8-flash' },
  'gemini-2.5-flash': { usage: 'Obsolète : redirigé vers gemini-3.5-flash-lite' },
};

// Modèles arrêtés, retirés de la liste
export const ARRETES = ['gemini-3.1-flash-lite-preview'];

export function fiche(nom, date = new Date()) {
  const m = CATALOGUE[nom];
  const prix = m?.prix?.(date);
  return {
    nom,
    performance: m?.performance || null,
    usage: m?.usage || (nom.endsWith('-latest') ? 'Alias : le modèle réel, donc le tarif, peut changer' : null),
    gratuit: m?.gratuit ?? null,
    prixEntree: prix?.entree ?? null,
    prixSortie: prix?.sortie ?? null,
  };
}

// Coût en dollars au tarif payant ; null si le tarif n'est pas connu
export function cout(nom, jetonsEntree, jetonsSortie) {
  const f = fiche(nom);
  return f.prixEntree === null ? null : (jetonsEntree * f.prixEntree + jetonsSortie * f.prixSortie) / 1e6;
}

export const NOMS_CONNUS = Object.keys(CATALOGUE).filter((n) => CATALOGUE[n].prix && !n.includes('argon'));
