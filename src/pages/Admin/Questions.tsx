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
import { aReviser, Changement, comparerVersions, etatPostes, listerVersions, QuestionVersion, Version } from '../../lib/questionnaires';
import { formatDate } from '../../lib/utils';
import { GROUPE_LABELS, GroupeQuestion, PROFIL_LABELS } from '../../types';
import { ArrowDown, ArrowUp, Eye, EyeOff, FilePlus, FileText, Pencil, Plus, RotateCcw, Send, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { GenerationIA } from './GenerationIA';
import { FicheModal } from './EditeurFiche';
import { Message, EtatMessage, erreur, succes } from './communs';

const GROUPES: GroupeQuestion[] = ['soft_skills', 'hard_skills', 'performance_projet'];
// Valeur conservée en base ; elle n'intervient pas dans le calcul des scores
const COEFFICIENTS: Record<GroupeQuestion, number> = { soft_skills: 5, hard_skills: 10, performance_projet: 10 };
const ORIGINES = { initial: 'reprise initiale', manuel: 'modification manuelle', ia: 'proposition IA' };
const CHANGEMENTS = {
  nouvelle: { label: 'Nouvelle', variant: 'success' },
  modifiee: { label: 'Modifiée', variant: 'warning' },
  retiree: { label: 'Retirée', variant: 'danger' },
} as const;

const nomVersion = (v: Version) => {
  if (v.statut === 'brouillon') return `Version ${v.numero} · brouillon`;
  const date = v.publie_le ? ` le ${formatDate(v.publie_le)}` : '';
  return `Version ${v.numero} · ${v.statut === 'publie' ? 'publiée' : 'archivée, publiée'}${date}`;
};

export function Questions() {
  const postes = optionsPostes();
  const [poste, setPoste] = useState(postes[0]?.value ?? '');
  const [versions, setVersions] = useState<Version[]>([]);
  const [choix, setChoix] = useState('');
  const [groupe, setGroupe] = useState<GroupeQuestion>('soft_skills');
  const [questions, setQuestions] = useState<QuestionVersion[]>([]);
  const [base, setBase] = useState<QuestionVersion[]>([]);
  const [message, setMessage] = useState<EtatMessage>(null);
  const [edition, setEdition] = useState<QuestionVersion | 'nouvelle' | null>(null);
  const [texte, setTexte] = useState('');
  const [ia, setIa] = useState(false);
  const [creation, setCreation] = useState(false);
  const [source, setSource] = useState('');
  const [generation, setGeneration] = useState(false);
  const [fiche, setFiche] = useState(false);

  const duPoste = versions.filter((v) => v.poste === poste);
  const publie = duPoste.find((v) => v.statut === 'publie');
  const brouillon = duPoste.find((v) => v.statut === 'brouillon');
  const version = duPoste.find((v) => v.id === choix) ?? brouillon ?? publie ?? duPoste[0];
  const modifiable = version?.statut === 'brouillon';
  const reference = version && duPoste.find((v) => v.id === version.base_id);

  const chargerVersions = async () => {
    try {
      setVersions(await listerVersions());
    } catch (e) {
      setMessage(erreur(e));
    }
  };

  const lire = async (id: string | undefined) => {
    if (!id) return [];
    const { data, error } = await supabase.from('questions').select('*').eq('questionnaire_id', id).order('ordre').order('created_at');
    if (error) throw error;
    return data as QuestionVersion[];
  };

  const chargerQuestions = async () => {
    try {
      const [actuelles, anciennes] = await Promise.all([lire(version?.id), lire(reference?.id)]);
      setQuestions(actuelles);
      setBase(anciennes);
    } catch (e) {
      setMessage(erreur(e));
    }
  };

  useEffect(() => {
    chargerVersions();
  }, []);

  useEffect(() => {
    setQuestions([]);
    setBase([]);
    chargerQuestions();
  }, [version?.id, reference?.id]);

  const visibles = questions.filter((q) => q.groupe === groupe);
  const changements = reference ? comparerVersions(base, questions) : [];

  const choisirPoste = (code: string) => {
    setPoste(code);
    setChoix('');
    setMessage(null);
  };

  const executer = async (requete: PromiseLike<{ error: unknown }>, texteSucces?: string) => {
    const { error } = await requete;
    if (error) setMessage(erreur(error));
    else if (texteSucces) setMessage(succes(texteSucces));
    await chargerQuestions();
  };

  // Opérations sur les versions : la liste doit être relue
  const surVersion = async (requete: PromiseLike<{ error: unknown }>, texteSucces: string) => {
    const { error } = await requete;
    setMessage(error ? erreur(error) : succes(texteSucces));
    setChoix('');
    await chargerVersions();
  };

  const creerBrouillon = (depuis?: string) =>
    surVersion(supabase.rpc('creer_brouillon', { p_poste: poste, p_depuis: depuis ?? null }), 'Brouillon créé');

  const nouveauBrouillon = () => {
    if (publie) creerBrouillon();
    else {
      setSource('');
      setCreation(true);
    }
  };

  const publier = () => {
    if (!version || !window.confirm(`Publier la version ${version.numero} ?\nLes nouvelles évaluations l'utiliseront. Les évaluations existantes ne changent pas.`)) return;
    surVersion(supabase.rpc('publier_questionnaire', { p_id: version.id }), 'Questionnaire publié');
  };

  const supprimerBrouillon = () => {
    if (!version || !window.confirm('Supprimer ce brouillon et ses questions ?')) return;
    surVersion(supabase.rpc('supprimer_brouillon', { p_id: version.id }), 'Brouillon supprimé');
  };

  const annuler = (c: Changement) => {
    if (c.type === 'nouvelle') return executer(supabase.from('questions').delete().eq('id', c.apres!.id));
    const a = c.avant!;
    const valeurs = { question: a.question, categorie_ia: a.categorie_ia, groupe: a.groupe, motif: null };
    if (c.type === 'modifiee') return executer(supabase.from('questions').update(valeurs).eq('id', c.apres!.id));
    const desactivee = questions.find((q) => q.reference === a.reference);
    if (desactivee) return executer(supabase.from('questions').update({ ...valeurs, actif: true }).eq('id', desactivee.id));
    return executer(
      supabase.from('questions').insert({
        ...valeurs, questionnaire_id: version!.id, profil: poste, reference: a.reference, coefficient: a.coefficient, ordre: a.ordre,
      })
    );
  };

  const deplacer = async (index: number, sens: -1 | 1) => {
    const liste = [...visibles];
    [liste[index], liste[index + sens]] = [liste[index + sens], liste[index]];
    // Renuméroter toute la rubrique évite les doublons d'ordre
    const resultats = await Promise.all(liste.map((q, i) => supabase.from('questions').update({ ordre: i + 1 }).eq('id', q.id)));
    const echec = resultats.find((r) => r.error);
    if (echec) setMessage(erreur(echec.error));
    await chargerQuestions();
  };

  const ouvrir = (q: QuestionVersion | 'nouvelle') => {
    setEdition(q);
    setTexte(q === 'nouvelle' ? '' : q.question);
    setIa(q === 'nouvelle' ? false : q.categorie_ia);
  };

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    if (!texte.trim() || !edition || !version) return;
    const valeurs = { question: texte.trim(), categorie_ia: ia };
    const requete =
      edition === 'nouvelle'
        ? supabase.from('questions').insert({
            ...valeurs,
            questionnaire_id: version.id,
            profil: poste,
            groupe,
            coefficient: COEFFICIENTS[groupe],
            ordre: Math.max(0, ...visibles.map((q) => q.ordre)) + 1,
          })
        : supabase.from('questions').update(valeurs).eq('id', edition.id);
    setEdition(null);
    await executer(requete, 'Question enregistrée');
  };

  const supprimer = async (q: QuestionVersion) => {
    if (!window.confirm(`Retirer la question « ${q.question} » de ce brouillon ?`)) return;
    await executer(supabase.from('questions').delete().eq('id', q.id), 'Question retirée');
  };

  const etat = etatPostes(postes.map((p) => p.value), versions);
  const autresPostes = postes
    .filter((p) => p.value !== poste && versions.some((v) => v.poste === p.value && v.statut === 'publie'))
    .map((p) => ({ value: p.value, label: p.label }));

  const rappel = (titre: string, codes: string[]) =>
    codes.length > 0 && (
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-900">
        <span className="font-semibold">{titre} :</span>
        {codes.map((c) => (
          <button key={c} type="button" onClick={() => choisirPoste(c)} className="rounded-full bg-white px-3 py-1 font-medium hover:bg-yellow-100">
            {PROFIL_LABELS[c]}
          </button>
        ))}
      </div>
    );

  return (
    <AdminLayout title="Questionnaire" subtitle={<p>Versions par poste. Une évaluation garde toujours les questions avec lesquelles elle a été créée.</p>}>
      <Card className={SURFACE}>
        <Message message={message} />
        {rappel('Sans questionnaire publié', etat.sansQuestionnaire)}
        {rappel('À réviser (publié depuis plus d’un an)', etat.aReviser)}

        <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="lg:w-80">
            <FormSelect id="q-poste" label="Poste" value={poste} options={postes} onChange={(e) => e.target.value && choisirPoste(e.target.value)} />
          </div>
          <div className="lg:flex-1">
            <FormSelect id="q-version" label="Version" value={version?.id ?? ''}
              options={duPoste.length ? duPoste.map((v) => ({ value: v.id, label: nomVersion(v) })) : [{ value: '', label: 'Aucune version' }]}
              onChange={(e) => setChoix(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <IconButton variant="outline" label="Fiche de poste" icon={<FileText size={18} />} onClick={() => setFiche(true)} disabled={!poste} />
            {!brouillon && (
              <>
                <IconButton variant="primary" label="Générer une proposition par IA" icon={<Sparkles size={18} />} onClick={() => setGeneration(true)} disabled={!poste} />
                <IconButton variant="outline" label="Créer un brouillon" icon={<FilePlus size={18} />} onClick={nouveauBrouillon} disabled={!poste} />
              </>
            )}
            {!brouillon && version?.statut === 'archive' && (
              <IconButton label="Repartir de cette version" icon={<RotateCcw size={18} />} onClick={() => creerBrouillon(version.id)} />
            )}
            {modifiable && (
              <>
                <IconButton variant="primary" label="Publier ce brouillon" icon={<Send size={18} />} onClick={publier} />
                <IconButton variant="outline" label="Ajouter une question" icon={<Plus size={18} />} onClick={() => ouvrir('nouvelle')} />
                <IconButton label="Supprimer le brouillon" icon={<Trash2 size={18} />} onClick={supprimerBrouillon} />
              </>
            )}
          </div>
        </div>

        {version && (
          <p className="mb-4 text-sm text-gray-500">
            <Badge variant={version.statut === 'publie' ? 'success' : version.statut === 'brouillon' ? 'warning' : 'info'}>
              {version.statut === 'publie' ? 'Publiée' : version.statut === 'brouillon' ? 'Brouillon' : 'Archivée'}
            </Badge>{' '}
            {ORIGINES[version.origine]}
            {version.createur && ` · créée par ${version.createur.nom}`}
            {version.publieur && ` · publiée par ${version.publieur.nom}`}
            {aReviser(version) && ' · à réviser'}
            {!modifiable && ' · figée : créez un brouillon pour la modifier'}
          </p>
        )}

        {version?.synthese && <p className="mb-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{version.synthese}</p>}
        {version && version.sources.length > 0 && (
          <details className="mb-3 text-sm">
            <summary className="cursor-pointer font-medium text-primary-700">Sources consultées ({version.sources.length})</summary>
            <ul className="mt-2 list-disc pl-5">
              {version.sources.map((s) => (
                <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="text-primary-700 underline">{s.titre}</a></li>
              ))}
            </ul>
          </details>
        )}

        {reference && (
          <details className="mb-4 rounded-lg border border-gray-200 p-3" open={modifiable && changements.length > 0}>
            <summary className="cursor-pointer text-sm font-semibold text-gray-900">
              {changements.length} différence(s) avec la version {reference.numero}
            </summary>
            <ul className="mt-2 max-h-96 divide-y divide-gray-100 overflow-y-auto">
              {changements.map((c) => {
                const q = (c.apres ?? c.avant)!;
                return (
                  <li key={q.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                    <div>
                      <Badge variant={CHANGEMENTS[c.type].variant}>{CHANGEMENTS[c.type].label}</Badge>{' '}
                      <span className="text-xs text-gray-500">{GROUPE_LABELS[q.groupe]}</span>
                      {c.type === 'modifiee' && <p className="text-gray-400 line-through">{c.avant!.question}</p>}
                      <p className={c.type === 'retiree' ? 'text-gray-400 line-through' : 'text-gray-900'}>
                        {q.question} {q.categorie_ia && <Badge variant="ia">IA</Badge>}
                      </p>
                      {c.apres?.motif && <p className="text-xs text-gray-500">Raison : {c.apres.motif}</p>}
                    </div>
                    {modifiable && <IconButton label="Annuler ce changement" icon={<Undo2 size={18} />} onClick={() => annuler(c)} />}
                  </li>
                );
              })}
            </ul>
          </details>
        )}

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
              {modifiable && (
                <div className="flex shrink-0 items-center gap-1">
                  <IconButton label="Monter" icon={<ArrowUp size={18} />} disabled={index === 0} onClick={() => deplacer(index, -1)} />
                  <IconButton label="Descendre" icon={<ArrowDown size={18} />} disabled={index === visibles.length - 1} onClick={() => deplacer(index, 1)} />
                  <IconButton label="Modifier" icon={<Pencil size={18} />} onClick={() => ouvrir(q)} />
                  <IconButton label={q.actif ? 'Désactiver' : 'Activer'} icon={q.actif ? <EyeOff size={18} /> : <Eye size={18} />} onClick={() => executer(supabase.from('questions').update({ actif: !q.actif }).eq('id', q.id))} />
                  <IconButton label="Supprimer" icon={<Trash2 size={18} />} onClick={() => supprimer(q)} />
                </div>
              )}
            </li>
          ))}
        </ol>
      </Card>

      <Modal isOpen={edition !== null} onClose={() => setEdition(null)} title={edition === 'nouvelle' ? 'Nouvelle question' : 'Modifier la question'}>
        <form onSubmit={enregistrer} className="space-y-4">
          <Textarea id="q-texte" label="Question" value={texte} onChange={(e) => setTexte(e.target.value)} rows={3} maxLength={300} required />
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={ia} onChange={(e) => setIa(e.target.checked)} />
            Compte dans le score « Compétences IA »
          </label>
          {edition !== 'nouvelle' && (
            <p className="text-xs text-gray-500">Pour changer de compétence, retirez la question et ajoutez-en une : la comparaison d'une année à l'autre suit la question modifiée.</p>
          )}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setEdition(null)}>Annuler</Button>
            <Button type="submit">Enregistrer</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={creation} onClose={() => setCreation(false)} title="Nouveau questionnaire">
        <form onSubmit={(e) => { e.preventDefault(); setCreation(false); creerBrouillon(versions.find((v) => v.poste === source && v.statut === 'publie')?.id); }} className="space-y-4">
          <FormSelect id="q-source" label="Copier les questions d'un autre poste (facultatif)" value={source} options={autresPostes} onChange={(e) => setSource(e.target.value)} />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setCreation(false)}>Annuler</Button>
            <Button type="submit">Créer le brouillon</Button>
          </div>
        </form>
      </Modal>

      <FicheModal ouvert={fiche} poste={poste} libelle={PROFIL_LABELS[poste] ?? ''} onFermer={() => setFiche(false)} />

      <GenerationIA ouvert={generation} poste={poste} libelle={PROFIL_LABELS[poste] ?? ''} aUnQuestionnaire={Boolean(publie)} modeles={autresPostes}
        onFermer={() => setGeneration(false)}
        onTermine={() => { setGeneration(false); setChoix(''); setMessage(succes('Brouillon proposé : relisez les différences avant de publier')); chargerVersions(); }} />
    </AdminLayout>
  );
}
