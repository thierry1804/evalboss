import { FormEvent, useEffect, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { SURFACE } from '../../components/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Textarea } from '../../components/ui/Textarea';
import { FormSelect } from '../../components/forms';
import { supabase } from '../../lib/supabase';
import { optionsPostes } from '../../lib/referentiels';
import { GROUPE_LABELS, GroupeQuestion } from '../../types';
import { ArrowDown, ArrowUp, Pencil, Trash2, Eye, EyeOff, Plus } from 'lucide-react';
import { Message, EtatMessage, erreur, succes } from './communs';

interface Question {
  id: string;
  profil: string;
  groupe: GroupeQuestion;
  question: string;
  categorie_ia: boolean;
  coefficient: number;
  ordre: number;
  actif: boolean;
}

const GROUPES: GroupeQuestion[] = ['soft_skills', 'hard_skills', 'performance_projet'];
// Valeur conservée en base ; elle n'intervient pas dans le calcul des scores
const COEFFICIENTS: Record<GroupeQuestion, number> = { soft_skills: 5, hard_skills: 10, performance_projet: 10 };

export function Questions() {
  const postes = optionsPostes();
  const [poste, setPoste] = useState(postes[0]?.value ?? '');
  const [groupe, setGroupe] = useState<GroupeQuestion>('soft_skills');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [message, setMessage] = useState<EtatMessage>(null);
  const [edition, setEdition] = useState<Question | 'nouvelle' | null>(null);
  const [texte, setTexte] = useState('');
  const [ia, setIa] = useState(false);

  const charger = async () => {
    const { data, error } = await supabase.from('questions').select('*').eq('profil', poste).order('ordre').order('created_at');
    if (error) setMessage(erreur(error));
    else setQuestions(data as Question[]);
  };

  useEffect(() => {
    charger();
  }, [poste]);

  const visibles = questions.filter((q) => q.groupe === groupe);

  const executer = async (requete: PromiseLike<{ error: unknown }>, texteSucces?: string) => {
    const { error } = await requete;
    if (error) setMessage(erreur(error));
    else if (texteSucces) setMessage(succes(texteSucces));
    await charger();
  };

  const deplacer = async (index: number, sens: -1 | 1) => {
    const liste = [...visibles];
    [liste[index], liste[index + sens]] = [liste[index + sens], liste[index]];
    // Renuméroter toute la rubrique évite les doublons d'ordre
    const resultats = await Promise.all(liste.map((q, i) => supabase.from('questions').update({ ordre: i + 1 }).eq('id', q.id)));
    const echec = resultats.find((r) => r.error);
    if (echec) setMessage(erreur(echec.error));
    await charger();
  };

  const ouvrir = (q: Question | 'nouvelle') => {
    setEdition(q);
    setTexte(q === 'nouvelle' ? '' : q.question);
    setIa(q === 'nouvelle' ? false : q.categorie_ia);
  };

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    if (!texte.trim() || !edition) return;
    const valeurs = { question: texte.trim(), categorie_ia: ia };
    const requete =
      edition === 'nouvelle'
        ? supabase.from('questions').insert({
            ...valeurs,
            profil: poste,
            groupe,
            coefficient: COEFFICIENTS[groupe],
            ordre: Math.max(0, ...visibles.map((q) => q.ordre)) + 1,
          })
        : supabase.from('questions').update(valeurs).eq('id', edition.id);
    setEdition(null);
    await executer(requete, 'Question enregistrée');
  };

  const supprimer = async (q: Question) => {
    if (!window.confirm(`Supprimer la question « ${q.question} » ?\nLes évaluations déjà créées la conservent.`)) return;
    await executer(supabase.from('questions').delete().eq('id', q.id), 'Question supprimée');
  };

  return (
    <AdminLayout title="Questionnaire" subtitle={<p>Questions posées pour chaque poste. Les évaluations existantes ne sont pas modifiées.</p>}>
      <Card className={SURFACE}>
        <Message message={message} />
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="sm:w-80">
            <FormSelect id="q-poste" label="Poste" value={poste} options={postes} onChange={(e) => setPoste(e.target.value)} />
          </div>
          <IconButton variant="primary" label="Ajouter une question" icon={<Plus size={18} />} onClick={() => ouvrir('nouvelle')} disabled={!poste} />
        </div>

        <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-gray-100 p-1">
          {GROUPES.map((g) => (
            <button key={g} type="button" aria-pressed={g === groupe} onClick={() => setGroupe(g)}
              className={`rounded-lg px-2 py-2 text-xs font-semibold sm:text-sm ${g === groupe ? 'bg-white text-primary-700 shadow' : 'text-gray-600'}`}>
              {GROUPE_LABELS[g]}
              <span className="block text-xs font-normal text-gray-500">
                {questions.filter((q) => q.groupe === g && q.actif).length} actives
              </span>
            </button>
          ))}
        </div>

        {visibles.length === 0 && <p className="py-8 text-center text-gray-500">Aucune question dans cette rubrique.</p>}
        <ol className="divide-y divide-gray-100">
          {visibles.map((q, index) => (
            <li key={q.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <p className={`text-sm ${q.actif ? 'text-gray-900' : 'text-gray-400 line-through'}`}>
                <span className="mr-2 text-gray-400">{index + 1}.</span>
                {q.question} {q.categorie_ia && <Badge variant="ia">IA</Badge>}
              </p>
              <div className="flex shrink-0 items-center gap-1">
                <IconButton label="Monter" icon={<ArrowUp size={18} />} disabled={index === 0} onClick={() => deplacer(index, -1)} />
                <IconButton label="Descendre" icon={<ArrowDown size={18} />} disabled={index === visibles.length - 1} onClick={() => deplacer(index, 1)} />
                <IconButton label="Modifier" icon={<Pencil size={18} />} onClick={() => ouvrir(q)} />
                <IconButton label={q.actif ? 'Désactiver' : 'Activer'} icon={q.actif ? <EyeOff size={18} /> : <Eye size={18} />} onClick={() => executer(supabase.from('questions').update({ actif: !q.actif }).eq('id', q.id))} />
                <IconButton label="Supprimer" icon={<Trash2 size={18} />} onClick={() => supprimer(q)} />
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <Modal isOpen={edition !== null} onClose={() => setEdition(null)} title={edition === 'nouvelle' ? 'Nouvelle question' : 'Modifier la question'}>
        <form onSubmit={enregistrer} className="space-y-4">
          <Textarea label="Question" value={texte} onChange={(e) => setTexte(e.target.value)} rows={3} maxLength={300} required />
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={ia} onChange={(e) => setIa(e.target.checked)} />
            Compte dans le score « Compétences IA »
          </label>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setEdition(null)}>Annuler</Button>
            <Button type="submit">Enregistrer</Button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
