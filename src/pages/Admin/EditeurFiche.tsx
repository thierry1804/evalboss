import { useEffect, useRef, useState } from 'react';
import { Save, Sparkles } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Textarea } from '../../components/ui/Textarea';
import { IconButton } from '../../components/ui/IconButton';
import { supabase } from '../../lib/supabase';
import { suivreTache } from '../../lib/api';
import { formatDateTime } from '../../lib/utils';
import { Message, EtatMessage, erreur, succes } from './communs';

export async function enregistrerFiche(poste: string, contenu: string) {
  // Une fiche vidée est supprimée
  const { error } = contenu.trim()
    ? await supabase.from('fiches_poste').upsert({ poste, contenu: contenu.trim() })
    : await supabase.from('fiches_poste').delete().eq('poste', poste);
  if (error) throw error;
}

interface Props {
  poste: string;
  valeur: string;
  onChange: (valeur: string) => void;
  recherche: boolean;
  onOccupe?: (occupe: boolean) => void;
}

// Fiche de poste enregistrée par poste : saisie libre ou proposition par IA à relire
export function EditeurFiche({ poste, valeur, onChange, recherche, onOccupe }: Props) {
  const [contexte, setContexte] = useState('');
  const [enregistree, setEnregistree] = useState('');
  const [suivi, setSuivi] = useState<{ le: string; par: string | null } | null>(null);
  const [sources, setSources] = useState<{ titre: string; url: string }[]>([]);
  const [action, setAction] = useState<'' | 'lecture' | 'proposition' | 'enregistrement'>('lecture');
  const [message, setMessage] = useState<EtatMessage>(null);
  const actif = useRef(true);

  const lire = async () => {
    const { data, error } = await supabase
      .from('fiches_poste')
      .select('contenu, modifie_le, auteur:managers(nom)')
      .eq('poste', poste)
      .maybeSingle();
    if (error) throw error;
    const fiche = data as unknown as { contenu: string; modifie_le: string; auteur: { nom: string } | null } | null;
    setEnregistree(fiche?.contenu ?? '');
    setSuivi(fiche ? { le: fiche.modifie_le, par: fiche.auteur?.nom ?? null } : null);
    return fiche?.contenu ?? '';
  };

  useEffect(() => {
    actif.current = true;
    setContexte('');
    setSources([]);
    setMessage(null);
    setAction('lecture');
    onChange('');
    lire()
      .then((contenu) => actif.current && onChange(contenu))
      .catch((e) => setMessage(erreur(e)))
      .finally(() => setAction(''));
    return () => {
      actif.current = false;
      onOccupe?.(false);
    };
  }, [poste]);

  const proposer = async () => {
    if (valeur.trim() && !window.confirm('La proposition remplacera le texte affiché (la fiche enregistrée ne change pas avant votre validation). Continuer ?')) return;
    setAction('proposition');
    onOccupe?.(true);
    setMessage(null);
    try {
      const tache = await suivreTache('/ia/fiche', { poste, contexte, actuelle: valeur, recherche }, () => actif.current);
      if (!actif.current) return;
      onChange(tache.texte ?? '');
      setSources(tache.sources ?? []);
      setMessage(succes('Fiche proposée : relisez-la, corrigez-la puis enregistrez'));
    } catch (e) {
      setMessage(erreur(e));
    } finally {
      setAction('');
      onOccupe?.(false);
    }
  };

  const enregistrer = async () => {
    setAction('enregistrement');
    try {
      await enregistrerFiche(poste, valeur);
      onChange(await lire());
      setMessage(succes('Fiche enregistrée'));
    } catch (e) {
      setMessage(erreur(e));
    } finally {
      setAction('');
    }
  };

  const modifiee = valeur.trim() !== enregistree;

  return (
    <fieldset className="space-y-2 rounded-lg border border-gray-200 p-3">
      <legend className="px-1 text-sm font-semibold text-gray-900">Fiche de poste</legend>
      <Message message={message} />
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Textarea id="f-contexte" label="Contexte pour la proposition : périmètre, équipe, objectifs (facultatif)" rows={2} maxLength={4000}
            value={contexte} onChange={(e) => setContexte(e.target.value)} />
        </div>
        <IconButton variant="outline" label="Proposer la fiche par IA" icon={<Sparkles size={18} />} className="mt-6"
          onClick={proposer} disabled={action !== ''} isLoading={action === 'proposition'} />
      </div>
      {action === 'proposition' && <p role="status" className="text-sm text-primary-700">Rédaction en cours…</p>}
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Textarea id="f-contenu" label="Texte de la fiche" rows={10} maxLength={8000} showCharCount value={valeur}
            disabled={action === 'lecture' || action === 'proposition'} onChange={(e) => onChange(e.target.value)} />
        </div>
        <IconButton variant="primary" label="Enregistrer la fiche" icon={<Save size={18} />} className="mt-6"
          onClick={enregistrer} disabled={action !== '' || !modifiee} isLoading={action === 'enregistrement'} />
      </div>
      <p className="text-xs text-gray-500">
        {suivi ? `Enregistrée le ${formatDateTime(suivi.le)}${suivi.par ? ` par ${suivi.par}` : ''}` : 'Aucune fiche enregistrée'}
        {modifiee && ' · modifications non enregistrées'}
      </p>
      {sources.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-primary-700">Sources consultées ({sources.length})</summary>
          <ul className="mt-1 list-disc pl-5">
            {sources.map((s) => (
              <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="text-primary-700 underline">{s.titre}</a></li>
            ))}
          </ul>
        </details>
      )}
    </fieldset>
  );
}

export function FicheModal({ ouvert, poste, libelle, onFermer }: { ouvert: boolean; poste: string; libelle: string; onFermer: () => void }) {
  const [valeur, setValeur] = useState('');
  const [recherche, setRecherche] = useState(true);

  return (
    <Modal isOpen={ouvert} onClose={onFermer} title={`Fiche de poste : ${libelle}`} size="lg">
      <div className="space-y-3">
        <EditeurFiche poste={poste} valeur={valeur} onChange={setValeur} recherche={recherche} />
        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" className="mt-1" checked={recherche} onChange={(e) => setRecherche(e.target.checked)} />
          <span>Rechercher sur le web pour la proposition (offre Gemini payante uniquement)</span>
        </label>
        <p className="text-xs text-gray-500">Pour une proposition, le poste, ces textes et les questions publiées sont envoyés à Google. N'y saisissez pas de noms.</p>
      </div>
    </Modal>
  );
}
