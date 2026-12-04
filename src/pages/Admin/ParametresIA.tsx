import { FormEvent, useEffect, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SURFACE } from '../../components/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Textarea';
import { FormInput } from '../../components/forms';
import { api } from '../../lib/api';
import { Message, EtatMessage, erreur, succes } from './communs';

interface Parametres {
  actif: boolean;
  modele: string;
  consignes: string;
  cleDefinie: boolean;
  cleFin: string | null;
}

export function ParametresIA() {
  const [p, setP] = useState<Parametres | null>(null);
  const [cle, setCle] = useState('');
  const [message, setMessage] = useState<EtatMessage>(null);
  const [action, setAction] = useState('');

  useEffect(() => {
    api<Parametres>('/ia').then(setP).catch((e) => setMessage(erreur(e)));
  }, []);

  const lancer = async (nom: string, tache: () => Promise<string>) => {
    setAction(nom);
    setMessage(null);
    try {
      setMessage(succes(await tache()));
    } catch (e) {
      setMessage(erreur(e));
    } finally {
      setAction('');
    }
  };

  const sauver = async (corps: Record<string, unknown>) => {
    setP(await api<Parametres>('/ia', 'PUT', corps));
    setCle('');
  };

  const enregistrer = (e: FormEvent) => {
    e.preventDefault();
    if (!p) return;
    lancer('enregistrer', async () => {
      await sauver({ actif: p.actif, modele: p.modele.trim(), consignes: p.consignes, cle: cle || undefined });
      return 'Paramètres enregistrés';
    });
  };

  const tester = () =>
    lancer('tester', async () => `Connexion réussie. Réponse du modèle : ${(await api<{ reponse: string }>('/ia/test', 'POST', {})).reponse}`);

  const supprimerCle = () => {
    if (!window.confirm('Supprimer la clé enregistrée ? L’IA sera désactivée.')) return;
    lancer('supprimer', async () => {
      await sauver({ supprimerCle: true });
      return 'Clé supprimée';
    });
  };

  return (
    <AdminLayout title="Intelligence artificielle" subtitle={<p>Analyses des évaluations et aide à la rédaction (Google Gemini)</p>}>
      <Card className={`max-w-3xl ${SURFACE}`}>
        <Message message={message} />
        {p && (
          <form onSubmit={enregistrer} className="space-y-5">
            <label className="flex items-center gap-3 font-medium text-gray-900">
              <input type="checkbox" className="h-5 w-5" checked={p.actif} onChange={(e) => setP({ ...p, actif: e.target.checked })} />
              Activer l'IA
            </label>
            <p className="rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
              Une fois activée, les réponses et commentaires des évaluations sont envoyés à Google. Pour l'aide au commentaire manager,
              le nom du collaborateur l'est aussi.
            </p>
            <FormInput id="ia-cle" type="password" autoComplete="off" label="Clé d'API Gemini" value={cle} onChange={(e) => setCle(e.target.value)}
              placeholder={p.cleDefinie ? `Clé enregistrée (…${p.cleFin}) : laisser vide pour la conserver` : 'Aucune clé enregistrée'}
              helperText="Conservée chiffrée sur le serveur, jamais renvoyée au navigateur." />
            <FormInput id="ia-modele" label="Modèle" value={p.modele} required onChange={(e) => setP({ ...p, modele: e.target.value })} />
            <Textarea label="Consignes de l'entreprise (ajoutées à chaque demande)" rows={5} maxLength={4000} showCharCount
              value={p.consignes} onChange={(e) => setP({ ...p, consignes: e.target.value })} />
            <div className="flex flex-wrap justify-end gap-3">
              {p.cleDefinie && <Button type="button" variant="ghost" onClick={supprimerCle}>Supprimer la clé</Button>}
              <Button type="button" variant="outline" onClick={tester} disabled={!p.cleDefinie} isLoading={action === 'tester'}>Tester</Button>
              <Button type="submit" isLoading={action === 'enregistrer'}>Enregistrer</Button>
            </div>
            <p className="text-right text-xs text-gray-500">« Tester » utilise la clé et le modèle enregistrés.</p>
          </form>
        )}
      </Card>
    </AdminLayout>
  );
}
