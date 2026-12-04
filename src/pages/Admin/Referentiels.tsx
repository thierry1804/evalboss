import { FormEvent, useEffect, useState } from 'react';
import { Eye, EyeOff, Pencil, Plus } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { SURFACE } from '../../components/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Modal } from '../../components/ui/Modal';
import { Textarea } from '../../components/ui/Textarea';
import { FormInput } from '../../components/forms';
import { supabase } from '../../lib/supabase';
import { chargerReferentiels, enCode, Niveau, Poste } from '../../lib/referentiels';
import { Message, EtatMessage, erreur, succes } from './communs';

type Table = 'postes' | 'niveaux_seniorite';
type Element = Niveau & Partial<Poste>;
interface Edition {
  table: Table;
  element: Element | null;
}

export function Referentiels() {
  const [donnees, setDonnees] = useState<Record<Table, Element[]>>({ postes: [], niveaux_seniorite: [] });
  const [message, setMessage] = useState<EtatMessage>(null);
  const [edition, setEdition] = useState<Edition | null>(null);
  const [libelle, setLibelle] = useState('');
  const [ordre, setOrdre] = useState(0);
  const [outils, setOutils] = useState('');

  const charger = async () => {
    const [postes, niveaux] = await Promise.all(
      (['postes', 'niveaux_seniorite'] as Table[]).map((t) => supabase.from(t).select('*').order('ordre').order('libelle'))
    );
    if (postes.error || niveaux.error) setMessage(erreur(postes.error || niveaux.error));
    else setDonnees({ postes: postes.data as Element[], niveaux_seniorite: niveaux.data as Element[] });
    await chargerReferentiels();
  };

  useEffect(() => {
    charger();
  }, []);

  const ouvrir = (table: Table, element: Element | null) => {
    setEdition({ table, element });
    setLibelle(element?.libelle ?? '');
    setOrdre(element?.ordre ?? donnees[table].length + 1);
    setOutils((element?.outils_ia ?? []).join('\n'));
  };

  const executer = async (requete: PromiseLike<{ error: unknown }>) => {
    const { error } = await requete;
    setMessage(error ? erreur(error) : succes('Référentiel mis à jour'));
    await charger();
  };

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    if (!edition || !libelle.trim()) return;
    const { table, element } = edition;
    const valeurs = {
      libelle: libelle.trim(),
      ordre,
      ...(table === 'postes' ? { outils_ia: outils.split('\n').map((o) => o.trim()).filter(Boolean) } : {}),
    };
    setEdition(null);
    await executer(
      element
        ? supabase.from(table).update(valeurs).eq('code', element.code)
        : supabase.from(table).insert({ ...valeurs, code: enCode(libelle) })
    );
  };

  const bloc = (table: Table, titre: string, aide: string) => (
    <Card className={SURFACE}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">{titre}</h3>
        <IconButton variant="primary" label="Ajouter" icon={<Plus size={18} />} onClick={() => ouvrir(table, null)} />
      </div>
      <p className="mb-3 text-sm text-gray-500">{aide}</p>
      <ul className="divide-y divide-gray-100">
        {donnees[table].map((x) => (
          <li key={x.code} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className={`font-medium ${x.actif ? 'text-gray-900' : 'text-gray-400 line-through'}`}>{x.libelle}</p>
              {table === 'postes' && <p className="truncate text-xs text-gray-500">{x.outils_ia?.join(', ') || 'Aucun outil IA'}</p>}
            </div>
            <div className="flex shrink-0 gap-1">
              <IconButton label="Modifier" icon={<Pencil size={18} />} onClick={() => ouvrir(table, x)} />
              <IconButton label={x.actif ? 'Désactiver' : 'Activer'} icon={x.actif ? <EyeOff size={18} /> : <Eye size={18} />} onClick={() => executer(supabase.from(table).update({ actif: !x.actif }).eq('code', x.code))} />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );

  return (
    <AdminLayout title="Référentiels" subtitle={<p>Postes, niveaux de séniorité et outils IA recommandés</p>}>
      <div className={message ? `mb-4 bg-white p-4 pb-0 ${SURFACE}` : ''}>
        <Message message={message} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr]">
        {bloc('postes', 'Postes', 'Un nouveau poste doit recevoir des questions dans « Questionnaire ». Un élément désactivé n’est plus proposé.')}
        {bloc('niveaux_seniorite', 'Niveaux de séniorité', 'L’historique conserve les niveaux désactivés.')}
      </div>

      <Modal isOpen={edition !== null} onClose={() => setEdition(null)} title={edition?.element ? 'Modifier' : 'Ajouter'}>
        <form onSubmit={enregistrer} className="space-y-4">
          <FormInput id="r-libelle" label="Libellé" value={libelle} required onChange={(e) => setLibelle(e.target.value)} />
          <FormInput id="r-ordre" type="number" label="Ordre d'affichage" value={ordre} onChange={(e) => setOrdre(Number(e.target.value))} />
          {edition?.table === 'postes' && (
            <Textarea label="Outils IA recommandés (un par ligne)" value={outils} onChange={(e) => setOutils(e.target.value)} rows={6} />
          )}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setEdition(null)}>Annuler</Button>
            <Button type="submit">Enregistrer</Button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
