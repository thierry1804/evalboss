import { FormEvent, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { SURFACE } from '../../components/PageHeader';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { IconButton } from '../../components/ui/IconButton';
import { FormInput } from '../../components/forms';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/utils';
import { dollars } from './modelesIA';
import { Message, EtatMessage, erreur, succes } from './communs';

interface Appel {
  id: number;
  cree_le: string;
  type: 'analyse' | 'commentaire' | 'test' | 'questionnaire' | 'fiche';
  modele: string;
  erreur: string | null;
  jetons_entree: number;
  jetons_sortie: number;
  cout_usd: number | null;
  matricule: string | null;
  utilisateur: string | null;
}

interface Historique {
  total: { appels: number; echecs: number; cout: number; sansTarif: number };
  mois: number;
  depuisCredit: number;
  credit: number | null;
  creditDepuis: string | null;
  solde: number | null;
  appels: Appel[];
}

const TYPES = { analyse: 'Analyse', commentaire: 'Aide commentaire', test: 'Test', questionnaire: 'Questionnaire', fiche: 'Fiche de poste' };

export function HistoriqueIA({ version }: { version: number }) {
  const [h, setH] = useState<Historique | null>(null);
  const [credit, setCredit] = useState('');
  const [message, setMessage] = useState<EtatMessage>(null);

  useEffect(() => {
    api<Historique>('/ia/historique').then(setH).catch((e) => setMessage(erreur(e)));
  }, [version]);

  const declarer = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setH(await api<Historique>('/ia/credit', 'PUT', { credit: credit.replace(',', '.').trim() }));
      setCredit('');
      setMessage(succes('Crédit enregistré'));
    } catch (err) {
      setMessage(erreur(err));
    }
  };

  const tuile = (titre: string, valeur: string, detail: string, alerte = false) => (
    <div className={`bg-white p-4 ${SURFACE}`}>
      <p className="text-sm text-gray-500">{titre}</p>
      <p className={`text-2xl font-bold ${alerte ? 'text-red-600' : 'text-gray-900'}`}>{valeur}</p>
      <p className="text-xs text-gray-500">{detail}</p>
    </div>
  );

  return (
    <section className="mt-6 space-y-4" aria-label="Coûts et historique">
      <Message message={message} />
      {h && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {tuile(
              'Solde estimé',
              h.solde === null ? '—' : dollars(h.solde, 2),
              h.credit === null
                ? 'Saisissez votre crédit ci-dessous'
                : `${dollars(h.credit, 2)} déclarés le ${formatDateTime(h.creditDepuis!)}`,
              h.solde !== null && h.solde <= 0
            )}
            {tuile('Dépensé ce mois', dollars(Number(h.mois)), 'Estimation au tarif payant')}
            {tuile('Dépensé au total', dollars(Number(h.total.cout)), `${h.total.appels} appel(s), dont ${h.total.echecs} en échec`)}
          </div>

          <Card className={SURFACE}>
            <form onSubmit={declarer} className="flex items-end gap-3">
              <div className="w-full sm:w-64">
                <FormInput id="ia-credit" inputMode="decimal" label="Crédit disponible ($)" placeholder="Ex. : 25"
                  value={credit} onChange={(e) => setCredit(e.target.value)} />
              </div>
              <IconButton type="submit" variant="primary" label="Enregistrer le crédit" icon={<Save size={18} />} disabled={!credit.trim()} />
            </form>
            <p className="mt-2 text-xs text-gray-500">
              Google ne communique pas le solde à l'application. Reportez ici le montant affiché dans{' '}
              <a href="https://aistudio.google.com/billing" target="_blank" rel="noreferrer" className="text-primary-700 underline">Google AI Studio</a> :
              les appels faits ensuite par cette application en sont déduits. Les autres usages de la clé ne sont pas comptés.
            </p>
          </Card>

          <Card className={SURFACE}>
            <h3 className="mb-3 text-lg font-semibold">Historique des appels</h3>
            {h.total.sansTarif > 0 && (
              <p className="mb-3 text-sm text-yellow-800">{h.total.sansTarif} appel(s) sans tarif connu ne sont pas chiffrés.</p>
            )}
            {h.appels.length === 0 ? (
              <p className="py-6 text-center text-gray-500">Aucun appel enregistré.</p>
            ) : (
              <div className="max-h-[28rem] overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-white text-xs uppercase text-gray-500">
                    <tr>
                      {['Date', 'Type', 'Modèle', 'Évaluation', 'Par', 'Jetons (envoyés / reçus)', 'Coût', 'Résultat'].map((t) => (
                        <th key={t} className="whitespace-nowrap px-2 py-2">{t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {h.appels.map((a) => (
                      <tr key={a.id}>
                        <td className="whitespace-nowrap px-2 py-2">{formatDateTime(a.cree_le)}</td>
                        <td className="whitespace-nowrap px-2 py-2">{TYPES[a.type]}</td>
                        <td className="whitespace-nowrap px-2 py-2">{a.modele}</td>
                        <td className="px-2 py-2">{a.matricule ?? '—'}</td>
                        <td className="whitespace-nowrap px-2 py-2">{a.utilisateur ?? 'Collaborateur'}</td>
                        <td className="whitespace-nowrap px-2 py-2">{a.jetons_entree} / {a.jetons_sortie}</td>
                        <td className="whitespace-nowrap px-2 py-2">{a.cout_usd === null ? '—' : dollars(Number(a.cout_usd), 6)}</td>
                        <td className="px-2 py-2">
                          <span title={a.erreur ?? undefined}>
                            <Badge variant={a.erreur ? 'danger' : 'success'}>{a.erreur ? 'Échec' : 'Réussi'}</Badge>
                          </span>
                          {a.erreur && <span className="block min-w-[14rem] text-xs text-gray-500">{a.erreur}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {h.appels.length === 200 && <p className="mt-2 text-xs text-gray-500">200 appels les plus récents.</p>}
          </Card>
        </>
      )}
    </section>
  );
}
