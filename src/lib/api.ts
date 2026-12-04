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
