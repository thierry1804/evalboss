import { FormEvent, useEffect, useState } from 'react';
import { PlugZap, RotateCcw, Save, Trash2 } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { SURFACE } from '../../components/PageHeader';
import { Card } from '../../components/ui/Card';
import { IconButton } from '../../components/ui/IconButton';
import { Textarea } from '../../components/ui/Textarea';
import { FormInput, FormSelect } from '../../components/forms';
import { api } from '../../lib/api';
import { Message, EtatMessage, erreur, succes } from './communs';
import { HistoriqueIA } from './HistoriqueIA';
import { FicheModele, ListeModeles, libelleModele } from './modelesIA';

interface Parametres {
  actif: boolean;
  modele: string;
  consignes: string;
  consignesCommentaire: string;
  defauts: { consignes: string; consignesCommentaire: string };
  cleDefinie: boolean;
  cleFin: string | null;
}

export function ParametresIA() {
  const [p, setP] = useState<Parametres | null>(null);
  const [cle, setCle] = useState('');
  const [message, setMessage] = useState<EtatMessage>(null);
  const [action, setAction] = useState('');
  const [liste, setListe] = useState<ListeModeles | null>(null);
  const [version, setVersion] = useState(0);

  const chargerModeles = () =>
    api<ListeModeles>('/ia/modeles').then(setListe).catch((e) => setMessage(erreur(e)));

  useEffect(() => {
    api<Parametres>('/ia').then(setP).catch((e) => setMessage(erreur(e)));
    chargerModeles();
  }, []);

  const lancer = async (nom: string, tache: () => Promise<string>) => {
    setAction(nom);
    setMessage(null);
    try {
      setMessage(succes(await tache()));
    } catch (e) {
      setMessage(erreur(e));
    } finally {
      setVersion((v) => v + 1);
      setAction('');
    }
  };

  const sauver = async (corps: Record<string, unknown>) => {
    setP(await api<Parametres>('/ia', 'PUT', corps));
    setCle('');
    await chargerModeles();
  };

  const enregistrer = (e: FormEvent) => {
    e.preventDefault();
    if (!p) return;
    lancer('enregistrer', async () => {
      const { actif, modele, consignes, consignesCommentaire } = p;
      await sauver({ actif, modele, consignes, consignesCommentaire, cle: cle || undefined });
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
      <Card className={SURFACE}>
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
            <FormSelect
              id="ia-modele"
              label="Modèle"
              value={p.modele}
              options={
                liste?.modeles.some((m) => m.nom === p.modele)
                  ? liste.modeles.map((m) => ({ value: m.nom, label: libelleModele(m) }))
                  : [{ value: p.modele, label: p.modele }]
              }
              onChange={(e) => e.target.value && setP({ ...p, modele: e.target.value })}
            />
            {liste && <FicheModele liste={liste} choisi={p.modele} onChoisir={(modele) => setP({ ...p, modele })} />}
            {(
              [
                ['consignes', "Consignes pour l'analyse d'une évaluation"],
                ['consignesCommentaire', "Consignes pour l'aide au commentaire manager"],
              ] as const
            ).map(([champ, libelle]) => (
              <div key={champ} className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <Textarea id={`ia-${champ}`} label={libelle} rows={6} maxLength={4000} showCharCount value={p[champ]}
                    onChange={(e) => setP({ ...p, [champ]: e.target.value })} />
                </div>
                <IconButton label="Rétablir le texte par défaut" icon={<RotateCcw size={18} />} className="mt-7"
                  disabled={p[champ] === p.defauts[champ]} onClick={() => setP({ ...p, [champ]: p.defauts[champ] })} />
              </div>
            ))}
            <p className="text-xs text-gray-500">
              Les réponses de l'évaluation et le format de la réponse attendue sont ajoutés automatiquement.
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              {p.cleDefinie && <IconButton label="Supprimer la clé" icon={<Trash2 size={18} />} onClick={supprimerCle} />}
              <IconButton variant="outline" label="Tester la connexion" icon={<PlugZap size={18} />} onClick={tester} disabled={!p.cleDefinie} isLoading={action === 'tester'} />
              <IconButton type="submit" variant="primary" label="Enregistrer" icon={<Save size={18} />} isLoading={action === 'enregistrer'} />
            </div>
            <p className="text-right text-xs text-gray-500">Le test de connexion utilise la clé et le modèle enregistrés.</p>
          </form>
        )}
      </Card>
      <HistoriqueIA version={version} />
    </AdminLayout>
  );
}
