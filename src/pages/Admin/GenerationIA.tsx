import { FormEvent, useEffect, useRef, useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Textarea';
import { FormSelect } from '../../components/forms';
import { api } from '../../lib/api';
import { Message, EtatMessage, erreur } from './communs';

interface Props {
  ouvert: boolean;
  poste: string;
  libelle: string;
  aUnQuestionnaire: boolean;
  modeles: { value: string; label: string }[];
  onFermer: () => void;
  onTermine: () => void;
}

export function GenerationIA({ ouvert, poste, libelle, aUnQuestionnaire, modeles, onFermer, onTermine }: Props) {
  const [fiche, setFiche] = useState('');
  const [veille, setVeille] = useState('');
  const [inspiration, setInspiration] = useState('');
  const [recherche, setRecherche] = useState(true);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<EtatMessage>(null);
  const actif = useRef(true);

  useEffect(() => {
    actif.current = true;
    return () => {
      actif.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enCours) {
      setFiche('');
      setInspiration('');
      setMessage(null);
    }
  }, [poste]);

  const lancer = async (e: FormEvent) => {
    e.preventDefault();
    setEnCours(true);
    setMessage(null);
    try {
      const { id } = await api<{ id: string }>('/ia/questionnaire', 'POST', { poste, fiche, veille, recherche, inspiration });
      let tache: { etat: string; erreur?: string } = { etat: 'en_cours' };
      while (tache.etat === 'en_cours' && actif.current) {
        await new Promise((r) => setTimeout(r, 3000));
        tache = await api(`/ia/questionnaire/${id}`);
      }
      if (tache.etat === 'echec') throw new Error(tache.erreur);
      if (actif.current) onTermine();
    } catch (err) {
      setMessage(erreur(err));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Modal isOpen={ouvert} onClose={() => !enCours && onFermer()} title={`Proposition par IA : ${libelle}`} size="lg">
      <form onSubmit={lancer} className="space-y-4">
        <Message message={message} />
        {!aUnQuestionnaire && (
          <FormSelect id="g-inspiration" label="S'inspirer du questionnaire d'un autre poste (facultatif)" value={inspiration}
            options={modeles} onChange={(e) => setInspiration(e.target.value)} />
        )}
        <Textarea id="g-fiche" label="Fiche de poste, missions (facultatif)" rows={5} maxLength={8000} value={fiche} onChange={(e) => setFiche(e.target.value)} />
        <Textarea id="g-veille" label="Notes de veille : ce qui a changé cette année (facultatif)" rows={3} maxLength={4000} value={veille} onChange={(e) => setVeille(e.target.value)} />
        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" className="mt-1" checked={recherche} onChange={(e) => setRecherche(e.target.checked)} />
          <span>Rechercher sur le web les évolutions récentes (offre Gemini payante uniquement)</span>
        </label>
        <p className="rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
          Le poste, ces textes et les questions existantes sont envoyés à Google ; aucune donnée de collaborateur. N'y saisissez pas de noms.
          Le résultat est un brouillon : rien n'est publié sans votre validation.
        </p>
        {enCours && <p role="status" className="text-sm text-primary-700">Génération en cours, cela peut prendre quelques minutes…</p>}
        <div className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onFermer} disabled={enCours}>Annuler</Button>
          <Button type="submit" isLoading={enCours}>Générer le brouillon</Button>
        </div>
      </form>
    </Modal>
  );
}
