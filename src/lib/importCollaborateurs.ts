import * as XLSX from 'xlsx';
import { PROFIL_LABELS, NIVEAU_SENIORITE_LABELS } from '../types';
import { enCode } from './referentiels';

export interface Collaborateur {
  matricule: string;
  nom: string;
  prenom: string;
  poste: string | null;
  niveau_seniorite: string | null;
  date_integration: string | null;
}

const normaliser = (v: unknown) =>
  String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

const COLONNES: Record<keyof Collaborateur, string[]> = {
  matricule: ['matricule', 'mat'],
  nom: ['nom'],
  prenom: ['prenom', 'prenoms'],
  poste: ['poste', 'fonction'],
  niveau_seniorite: ['niveau', 'niveaudeseniorite', 'seniorite'],
  date_integration: ['dateintegration', 'datedintegration', 'dateembauche', 'datedembauche'],
};

const deux = (n: number) => String(n).padStart(2, '0');

// Accepte une date Excel, AAAA-MM-JJ ou JJ/MM/AAAA
function lireDate(valeur: unknown): string | null | undefined {
  if (valeur === '' || valeur === undefined || valeur === null) return null;
  if (typeof valeur === 'number') {
    const d = XLSX.SSF.parse_date_code(valeur);
    return d ? `${d.y}-${deux(d.m)}-${deux(d.d)}` : undefined;
  }
  const texte = String(valeur).trim();
  let m = texte.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let parties = m ? [+m[1], +m[2], +m[3]] : null;
  if (!parties) {
    m = texte.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    parties = m ? [+m[3], +m[2], +m[1]] : null;
  }
  if (!parties) return undefined;
  const [a, mois, jour] = parties;
  const date = new Date(Date.UTC(a, mois - 1, jour));
  return date.getUTCMonth() === mois - 1 && date.getUTCDate() === jour ? `${a}-${deux(mois)}-${deux(jour)}` : undefined;
}

const chercherCode = (libelles: Record<string, string>, valeur: string) =>
  Object.entries(libelles).find(([code, libelle]) => [normaliser(code), normaliser(libelle), normaliser(libelle.replace(/\(.*\)/, ''))].includes(normaliser(valeur)))?.[0];

export interface NouveauPoste {
  code: string;
  libelle: string;
}

export interface Import {
  lignes: Collaborateur[];
  erreurs: string[];
  nouveauxPostes: NouveauPoste[];
}

export async function lireFichier(fichier: File): Promise<Import> {
  const csv = /\.csv$/i.test(fichier.name);
  // Les CSV sont décodés en UTF-8 et leurs valeurs laissées en texte (dates au format français)
  const classeur = csv
    ? XLSX.read(await fichier.text(), { type: 'string', raw: true })
    : XLSX.read(await fichier.arrayBuffer(), { type: 'array' });
  const brut = XLSX.utils.sheet_to_json<Record<string, unknown>>(classeur.Sheets[classeur.SheetNames[0]], { defval: '', raw: true });
  const lignes = new Map<string, Collaborateur>();
  const erreurs: string[] = [];
  const aCreer: Record<string, string> = {};

  brut.forEach((ligne, index) => {
    const cellules = new Map(Object.entries(ligne).map(([k, v]) => [normaliser(k), v]));
    const lire = (champ: keyof Collaborateur) => COLONNES[champ].map((c) => cellules.get(c)).find((v) => v !== undefined) ?? '';
    const numero = `Ligne ${index + 2}`;
    const matricule = String(lire('matricule')).trim();
    const nom = String(lire('nom')).trim();
    const prenom = String(lire('prenom')).trim();
    if (!matricule && !nom && !prenom) return;
    if (!/^[A-Za-z0-9]+$/.test(matricule)) return void erreurs.push(`${numero} : matricule absent ou invalide`);
    if (!nom || !prenom) return void erreurs.push(`${numero} : nom ou prénom manquant`);

    const textePoste = String(lire('poste')).trim();
    const texteNiveau = String(lire('niveau_seniorite')).trim();
    // Un poste absent des référentiels sera créé à l'import
    const libellePoste = textePoste.replace(/\s+/g, ' ');
    const connu = textePoste ? chercherCode({ ...PROFIL_LABELS, ...aCreer }, libellePoste) : null;
    const poste = connu === undefined ? enCode(libellePoste) : connu;
    const niveau = texteNiveau ? chercherCode(NIVEAU_SENIORITE_LABELS, texteNiveau) : null;
    const date = lireDate(lire('date_integration'));
    if (poste === '') return void erreurs.push(`${numero} : libellé de poste invalide « ${textePoste} »`);
    if (niveau === undefined) return void erreurs.push(`${numero} : niveau inconnu « ${texteNiveau} »`);
    if (date === undefined) return void erreurs.push(`${numero} : date d'intégration illisible`);
    if (lignes.has(matricule)) erreurs.push(`${numero} : matricule ${matricule} en double, dernière valeur retenue`);
    if (poste && connu === undefined) aCreer[poste] = libellePoste;
    lignes.set(matricule, { matricule, nom, prenom, poste, niveau_seniorite: niveau, date_integration: date });
  });

  // Seuls les postes encore utilisés après élimination des doublons sont créés
  const utilises = new Set([...lignes.values()].map((l) => l.poste));
  const nouveauxPostes = Object.entries(aCreer)
    .filter(([code]) => utilises.has(code))
    .map(([code, libelle]) => ({ code, libelle }));

  return { lignes: [...lignes.values()], erreurs, nouveauxPostes };
}

export function telechargerModele() {
  const feuille = XLSX.utils.aoa_to_sheet([
    ['Matricule', 'Nom', 'Prénom', 'Poste', 'Niveau', "Date d'intégration"],
    ['1234', 'Nom', 'Prénom', 'Développeur', 'Confirmé', '15/03/2023'],
  ]);
  const classeur = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(classeur, feuille, 'Collaborateurs');
  XLSX.writeFile(classeur, 'modele-collaborateurs.xlsx');
}
