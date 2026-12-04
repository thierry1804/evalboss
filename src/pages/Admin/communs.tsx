import { AlertCircle, CheckCircle } from 'lucide-react';

export function Message({ message }: { message: { type: 'ok' | 'erreur'; texte: string } | null }) {
  if (!message) return null;
  const ok = message.type === 'ok';
  const Icone = ok ? CheckCircle : AlertCircle;
  return (
    <div
      role={ok ? 'status' : 'alert'}
      className={`mb-4 flex gap-3 rounded-xl border px-4 py-3 text-sm ${
        ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'
      }`}
    >
      <Icone size={18} className="shrink-0" aria-hidden="true" />
      <span>{message.texte}</span>
    </div>
  );
}

export type EtatMessage = { type: 'ok' | 'erreur'; texte: string } | null;
export const erreur = (e: unknown): EtatMessage => ({ type: 'erreur', texte: (e as Error).message || 'Erreur inconnue' });
export const succes = (texte: string): EtatMessage => ({ type: 'ok', texte });
