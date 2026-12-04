// Service interne pour les opérations qui exigent un secret : comptes utilisateurs et IA.
import { createServer } from 'node:http';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { promptAnalyse, promptCommentaire, CONSIGNES_ANALYSE, CONSIGNES_COMMENTAIRE } from './prompts.js';

const { SERVICE_ROLE_KEY, JWT_SECRET } = process.env;
const GOTRUE = process.env.GOTRUE_URL || 'http://gotrue:9999';
const REST = process.env.REST_URL || 'http://postgrest:3000';
const GEMINI = process.env.GEMINI_URL || 'https://generativelanguage.googleapis.com/v1beta/models';
if (!SERVICE_ROLE_KEY || !JWT_SECRET) throw new Error('SERVICE_ROLE_KEY et JWT_SECRET requis');

class Erreur extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// --- chiffrement de la clé d'API au repos
const cle = createHash('sha256').update('parametres-ia:' + JWT_SECRET).digest();
const chiffrer = (texte) => {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', cle, iv);
  const data = Buffer.concat([c.update(texte, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
};
const dechiffrer = (valeur) => {
  const b = Buffer.from(valeur, 'base64');
  const d = createDecipheriv('aes-256-gcm', cle, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
};

// --- accès internes
async function appel(url, { method = 'GET', body, token = SERVICE_ROLE_KEY, headers = {} } = {}) {
  const r = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, apikey: token, 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const texte = await r.text();
  const data = texte ? JSON.parse(texte) : null;
  if (!r.ok) throw new Erreur(r.status < 500 ? 400 : 502, data?.msg || data?.message || data?.error_description || 'Erreur interne');
  return data;
}
const base = (chemin, options) => appel(`${REST}/${chemin}`, options);
const auth = (chemin, options) => appel(`${GOTRUE}/${chemin}`, options);

// --- identité de l'appelant
async function appelant(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!token) return null;
  try {
    const user = await auth('user', { token });
    const [membre] = await base(`managers?id=eq.${user.id}&actif=is.true&select=id,role`);
    return membre || null;
  } catch {
    return null;
  }
}
async function exiger(req, role) {
  const m = await appelant(req);
  if (!m) throw new Erreur(401, 'Connexion requise');
  if (role === 'admin' && m.role !== 'admin') throw new Erreur(403, 'Réservé aux administrateurs');
  return m;
}

// --- utilisateurs
function verifierCompte({ email, nom, role, motdepasse }, creation) {
  if (creation && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '')) throw new Erreur(400, 'Adresse e-mail invalide');
  if ((creation || nom !== undefined) && !String(nom || '').trim()) throw new Erreur(400, 'Le nom est requis');
  if ((creation || role !== undefined) && !['admin', 'manager'].includes(role)) throw new Erreur(400, 'Rôle invalide');
  if ((creation || motdepasse) && String(motdepasse || '').length < 10) throw new Erreur(400, 'Le mot de passe doit contenir au moins 10 caractères');
}

async function listerUtilisateurs() {
  const [membres, comptes] = await Promise.all([base('managers?select=id,email,nom,role,actif&order=nom'), auth('admin/users?per_page=1000')]);
  const connexions = new Map(comptes.users.map((u) => [u.id, u.last_sign_in_at]));
  return membres.map((m) => ({ ...m, derniereConnexion: connexions.get(m.id) || null }));
}

async function creerUtilisateur(corps) {
  verifierCompte(corps, true);
  const email = corps.email.trim().toLowerCase();
  const user = await auth('admin/users', { method: 'POST', body: { email, password: corps.motdepasse, email_confirm: true } });
  try {
    await base('managers', { method: 'POST', body: { id: user.id, email, nom: corps.nom.trim(), role: corps.role } });
  } catch (e) {
    await auth(`admin/users/${user.id}`, { method: 'DELETE' });
    throw e;
  }
  return { id: user.id };
}

async function modifierUtilisateur(id, corps, moi) {
  verifierCompte(corps, false);
  if (id === moi.id && (corps.actif === false || (corps.role && corps.role !== 'admin')))
    throw new Erreur(400, 'Vous ne pouvez pas retirer vos propres droits');
  const [existant] = await base(`managers?id=eq.${id}&select=id`);
  if (!existant) throw new Erreur(404, 'Compte introuvable');

  const compte = {};
  if (corps.motdepasse) compte.password = corps.motdepasse;
  if (corps.actif !== undefined) compte.ban_duration = corps.actif ? 'none' : '876000h';
  if (Object.keys(compte).length) await auth(`admin/users/${id}`, { method: 'PUT', body: compte });

  const fiche = {};
  if (corps.nom !== undefined) fiche.nom = corps.nom.trim();
  if (corps.role !== undefined) fiche.role = corps.role;
  if (corps.actif !== undefined) fiche.actif = Boolean(corps.actif);
  if (Object.keys(fiche).length) await base(`managers?id=eq.${id}`, { method: 'PATCH', body: fiche });
  return { ok: true };
}

// --- IA
const parametres = async () => (await base('parametres_ia?id=eq.1'))[0];

async function lireParametres() {
  const p = await parametres();
  return {
    actif: p.actif, modele: p.modele,
    consignes: p.consignes || CONSIGNES_ANALYSE,
    consignesCommentaire: p.consignes_commentaire || CONSIGNES_COMMENTAIRE,
    defauts: { consignes: CONSIGNES_ANALYSE, consignesCommentaire: CONSIGNES_COMMENTAIRE },
    cleDefinie: Boolean(p.cle_api_chiffree),
    cleFin: p.cle_api_chiffree ? dechiffrer(p.cle_api_chiffree).slice(-4) : null,
  };
}

async function ecrireParametres(corps) {
  const maj = { updated_at: new Date().toISOString() };
  if (corps.actif !== undefined) maj.actif = Boolean(corps.actif);
  if (corps.modele !== undefined) {
    if (!/^[A-Za-z0-9._-]{3,80}$/.test(corps.modele)) throw new Erreur(400, 'Nom de modèle invalide');
    maj.modele = corps.modele;
  }
  // Un texte identique au défaut n'est pas enregistré, pour suivre les futures évolutions du défaut
  const consignes = (valeur, defaut) => {
    const texte = String(valeur).replace(/\r\n/g, '\n').trim().slice(0, 4000);
    return texte === defaut ? '' : texte;
  };
  if (corps.consignes !== undefined) maj.consignes = consignes(corps.consignes, CONSIGNES_ANALYSE);
  if (corps.consignesCommentaire !== undefined) maj.consignes_commentaire = consignes(corps.consignesCommentaire, CONSIGNES_COMMENTAIRE);
  if (corps.cle) maj.cle_api_chiffree = chiffrer(String(corps.cle).trim());
  if (corps.supprimerCle) { maj.cle_api_chiffree = null; maj.actif = false; }
  await base('parametres_ia?id=eq.1', { method: 'PATCH', body: maj });
  return lireParametres();
}

// Modèles proposés quand la liste ne peut pas être demandée à Google
const MODELES_CONNUS = ['gemini-3-flash-preview', 'gemini-flash-latest', 'gemini-pro-latest', 'gemini-2.5-flash', 'gemini-2.5-pro'];
const HORS_TEXTE = /tts|image|audio|transcribe|computer-use|robotics|customtools|omni|embedding/;

async function listerModeles() {
  const p = await parametres();
  let modeles = [];
  if (p.cle_api_chiffree) {
    try {
      const r = await fetch(`${GEMINI}?pageSize=200`, {
        headers: { 'x-goog-api-key': dechiffrer(p.cle_api_chiffree) },
        signal: AbortSignal.timeout(15000),
      });
      if (r.ok) {
        modeles = ((await r.json()).models || [])
          .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
          .map((m) => m.name.replace(/^models\//, ''))
          .filter((nom) => nom.startsWith('gemini-') && !HORS_TEXTE.test(nom));
      }
    } catch (e) {
      console.error('Liste des modèles indisponible :', e.message);
    }
  }
  const enDirect = modeles.length > 0;
  if (!enDirect) modeles = [...MODELES_CONNUS];
  if (!modeles.includes(p.modele)) modeles.push(p.modele);
  return { modeles: modeles.sort(), enDirect };
}

const EXPLICATIONS = {
  400: 'Demande refusée : vérifiez la clé et le modèle',
  401: 'Clé d\'API refusée',
  402: 'Crédits prépayés épuisés : rechargez le projet dans Google AI Studio (https://ai.studio/projects)',
  403: 'Clé d\'API refusée ou non autorisée pour ce modèle',
  404: 'Modèle indisponible : choisissez-en un autre',
  429: 'Quota dépassé : réessayez plus tard ou vérifiez la facturation du projet',
};

async function generer(p, texte) {
  const cleApi = dechiffrer(p.cle_api_chiffree);
  const r = await fetch(`${GEMINI}/${p.modele}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cleApi },
    body: JSON.stringify({ contents: [{ parts: [{ text: texte }] }] }),
    signal: AbortSignal.timeout(60000),
  }).catch((e) => {
    console.error('Gemini injoignable :', e.message);
    throw new Erreur(502, 'Gemini est injoignable ou ne répond pas à temps');
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Erreur(502, `Gemini (${r.status}) : ${EXPLICATIONS[r.status] || data.error?.message || 'erreur inconnue'}`);
  const sortie = data.candidates?.[0]?.content?.parts?.map((x) => x.text || '').join('');
  if (!sortie) throw new Erreur(502, 'Réponse vide du modèle');
  return sortie;
}

async function iaPrete() {
  const p = await parametres();
  return p.actif && p.cle_api_chiffree ? p : null;
}

async function dossier(id) {
  if (!UUID.test(id || '')) throw new Erreur(400, 'Identifiant invalide');
  const [e] = await base(`evaluations?id=eq.${id}`);
  if (!e) throw new Erreur(404, 'Évaluation introuvable');
  const [poste] = await base(`postes?code=eq.${encodeURIComponent(e.poste)}&select=libelle`);
  const [niveau] = await base(`niveaux_seniorite?code=eq.${encodeURIComponent(e.niveau_seniorite)}&select=libelle`);
  return { e, poste: poste?.libelle || e.poste, niveau: niveau?.libelle || e.niveau_seniorite };
}

const enCours = new Map();
async function analyse(req, corps) {
  const { e, poste, niveau } = await dossier(corps.evaluationId);
  const membre = await appelant(req);
  if (e.analyse_ia) return { analyse: e.analyse_ia };
  const p = await iaPrete();
  if (!p) return { analyse: null };
  // Sans connexion : uniquement pour une évaluation entièrement notée
  if (!membre && !e.reponses.every((r) => r.noteCollaborateur >= 1)) return { analyse: null };

  if (!enCours.has(e.id)) {
    enCours.set(e.id, (async () => {
      const sortie = await generer(p, promptAnalyse(e, poste, niveau, p.consignes));
      let json;
      try { json = JSON.parse(sortie.match(/\{[\s\S]*\}/)[0]); } catch { throw new Erreur(502, 'Format de réponse du modèle invalide'); }
      const liste = (v) => (Array.isArray(v) ? v.map(String) : []);
      const resultat = {
        pointsForts: liste(json.pointsForts), axesAmelioration: liste(json.axesAmelioration),
        recommandationsPrioritaires: liste(json.recommandationsPrioritaires), planProgression: liste(json.planProgression),
        analyseDetaillee: String(json.analyseDetaillee || ''), dateGeneration: new Date().toISOString(),
      };
      // L'analyse d'un brouillon est provisoire : elle n'est conservée qu'après soumission ou à la demande d'un manager
      if (e.statut !== 'brouillon' || membre) await base(`evaluations?id=eq.${e.id}`, { method: 'PATCH', body: { analyse_ia: resultat } });
      return resultat;
    })().finally(() => enCours.delete(e.id)));
  }
  return { analyse: await enCours.get(e.id) };
}

async function commentaire(req, corps) {
  await exiger(req);
  const p = await iaPrete();
  if (!p) throw new Erreur(409, 'L\'IA n\'est pas activée');
  const { e, poste, niveau } = await dossier(corps.evaluationId);
  const notes = new Map((Array.isArray(corps.reponses) ? corps.reponses : []).map((r) => [r.id, r]));
  const reponses = e.reponses.map((r) => {
    const n = notes.get(r.id);
    return n && n.noteManager >= 1 && n.noteManager <= 5
      ? { ...r, noteManager: Number(n.noteManager), commentaireManager: String(n.commentaireManager || '').slice(0, 500) }
      : { ...r, noteManager: undefined };
  });
  const texte = await generer(p, promptCommentaire(e, reponses, poste, niveau, String(corps.existant || '').slice(0, 1000), p.consignes_commentaire));
  return { commentaire: texte.replace(/```\w*\n?/g, '').trim().slice(0, 1000) };
}

async function router(req, chemin, corps) {
  const m = req.method;
  if (m === 'GET' && chemin === '/sante') return { ok: true };
  if (chemin === '/utilisateurs') {
    await exiger(req, 'admin');
    if (m === 'GET') return listerUtilisateurs();
    if (m === 'POST') return creerUtilisateur(corps);
  }
  const u = chemin.match(/^\/utilisateurs\/([^/]+)$/);
  if (u && m === 'PATCH' && UUID.test(u[1])) return modifierUtilisateur(u[1], corps, await exiger(req, 'admin'));
  if (chemin === '/ia') {
    await exiger(req, 'admin');
    if (m === 'GET') return lireParametres();
    if (m === 'PUT') return ecrireParametres(corps);
  }
  if (m === 'GET' && chemin === '/ia/modeles') {
    await exiger(req, 'admin');
    return listerModeles();
  }
  if (m === 'POST' && chemin === '/ia/test') {
    await exiger(req, 'admin');
    const p = await parametres();
    if (!p.cle_api_chiffree) throw new Erreur(400, 'Aucune clé enregistrée');
    return { reponse: (await generer(p, 'Réponds uniquement par le mot OK.')).trim().slice(0, 100) };
  }
  if (m === 'POST' && chemin === '/ia/analyse') return analyse(req, corps);
  if (m === 'POST' && chemin === '/ia/commentaire') return commentaire(req, corps);
  throw new Erreur(404, 'Introuvable');
}

async function lireCorps(req) {
  let taille = 0;
  const morceaux = [];
  for await (const m of req) {
    taille += m.length;
    if (taille > 200_000) throw new Erreur(413, 'Requête trop volumineuse');
    morceaux.push(m);
  }
  if (!taille) return {};
  try { return JSON.parse(Buffer.concat(morceaux).toString('utf8')) || {}; } catch { throw new Erreur(400, 'JSON invalide'); }
}

createServer(async (req, res) => {
  const repondre = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };
  try {
    const chemin = new URL(req.url, 'http://api').pathname;
    repondre(200, await router(req, chemin, await lireCorps(req)));
  } catch (e) {
    if (!(e instanceof Erreur)) console.error(e);
    repondre(e.status || 500, { erreur: e instanceof Erreur ? e.message : 'Erreur interne' });
  }
}).listen(8000, () => console.log('api prête'));
