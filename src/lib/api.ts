import { supabase } from './supabase';

// Appels au service interne (comptes utilisateurs et IA)
export async function api<T>(chemin: string, method = 'GET', corps?: unknown): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const reponse = await fetch(`/api${chemin}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  const data = await reponse.json().catch(() => ({}));
  if (!reponse.ok) {
    throw new Error(data.erreur || (reponse.status === 429 ? 'Trop de requêtes, réessayez dans un instant' : 'Erreur du serveur'));
  }
  return data as T;
}

export interface Tache {
  etat: 'en_cours' | 'termine' | 'echec';
  erreur?: string;
  texte?: string;
  sources?: { titre: string; url: string }[];
}

// Lance une génération longue et attend son résultat ; « continuer » permet d'abandonner le suivi
export async function suivreTache(chemin: string, corps: unknown, continuer: () => boolean): Promise<Tache> {
  const { id } = await api<{ id: string }>(chemin, 'POST', corps);
  let tache: Tache = { etat: 'en_cours' };
  while (tache.etat === 'en_cours' && continuer()) {
    await new Promise((r) => setTimeout(r, 3000));
    tache = await api<Tache>(`/ia/taches/${id}`);
  }
  if (tache.etat === 'echec') throw new Error(tache.erreur);
  return tache;
}
