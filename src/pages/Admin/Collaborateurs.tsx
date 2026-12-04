import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { Download, Pencil, Trash2, Upload, UserPlus } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { SURFACE } from '../../components/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Modal } from '../../components/ui/Modal';
import { FormDatePicker, FormInput, FormSelect } from '../../components/forms';
import { supabase } from '../../lib/supabase';
import { chargerReferentiels, optionsNiveaux, optionsPostes } from '../../lib/referentiels';
import { Collaborateur, Import, lireFichier, telechargerModele } from '../../lib/importCollaborateurs';
import { PROFIL_LABELS, NIVEAU_SENIORITE_LABELS } from '../../types';
import { formatDate } from '../../lib/utils';
import { Message, EtatMessage, erreur, succes } from './communs';

const VIDE: Collaborateur = { matricule: '', nom: '', prenom: '', poste: null, niveau_seniorite: null, date_integration: null };

export function Collaborateurs() {
  const [liste, setListe] = useState<Collaborateur[]>([]);
  const [recherche, setRecherche] = useState('');
  const [message, setMessage] = useState<EtatMessage>(null);
  const [apercu, setApercu] = useState<Import | null>(null);
  const [form, setForm] = useState<Collaborateur | null>(null);
  const [nouveau, setNouveau] = useState(false);
  const [enCours, setEnCours] = useState(false);

  const charger = async () => {
    const { data, error } = await supabase.from('collaborateurs').select('*').order('nom').order('prenom');
    if (error) setMessage(erreur(error));
    else setListe(data as Collaborateur[]);
  };

  useEffect(() => {
    charger();
  }, []);

  const choisirFichier = async (e: ChangeEvent<HTMLInputElement>) => {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (!fichier) return;
    setMessage(null);
    try {
      setApercu(await lireFichier(fichier));
    } catch (err) {
      setMessage(erreur(err));
    }
  };

  const importer = async () => {
    if (!apercu) return;
    setEnCours(true);
    const maintenant = new Date().toISOString();
    const { lignes, nouveauxPostes } = apercu;
    // Les postes manquants doivent exister avant les collaborateurs qui les référencent
    let { error } = nouveauxPostes.length
      ? await supabase
          .from('postes')
          .upsert(nouveauxPostes.map((p) => ({ ...p, ordre: 100 })), { onConflict: 'code', ignoreDuplicates: true })
      : { error: null };
    if (!error) {
      await chargerReferentiels();
      ({ error } = await supabase
        .from('collaborateurs')
        .upsert(lignes.map((l) => ({ ...l, updated_at: maintenant })), { onConflict: 'matricule' }));
    }
    setEnCours(false);
    const postesCrees = nouveauxPostes.length
      ? `, ${nouveauxPostes.length} poste(s) créé(s). Ajoutez leurs questions dans « Questionnaire »`
      : '';
    setMessage(error ? erreur(error) : succes(`${lignes.length} collaborateur(s) importé(s)${postesCrees}`));
    setApercu(null);
    await charger();
  };

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const valeurs = { ...form, matricule: form.matricule.trim(), updated_at: new Date().toISOString() };
    const { error } = nouveau
      ? await supabase.from('collaborateurs').insert(valeurs)
      : await supabase.from('collaborateurs').update(valeurs).eq('matricule', form.matricule);
    setForm(null);
    setMessage(error ? erreur(error) : succes('Collaborateur enregistré'));
    await charger();
  };

  const supprimer = async (c: Collaborateur) => {
    if (!window.confirm(`Retirer ${c.prenom} ${c.nom} du référentiel ?\nSes évaluations sont conservées.`)) return;
    const { error } = await supabase.from('collaborateurs').delete().eq('matricule', c.matricule);
    setMessage(error ? erreur(error) : succes('Collaborateur retiré'));
    await charger();
  };

  const terme = recherche.toLowerCase();
  const visibles = liste.filter((c) => `${c.matricule} ${c.nom} ${c.prenom}`.toLowerCase().includes(terme));
  const modifier = (valeurs: Partial<Collaborateur>) => setForm((f) => (f ? { ...f, ...valeurs } : f));

  return (
    <AdminLayout title="Collaborateurs" subtitle={<p>Référentiel utilisé pour pré-remplir le formulaire à partir du matricule</p>}>
      <Card className={SURFACE}>
        <Message message={message} />
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex-1">
            <FormInput aria-label="Rechercher" placeholder="Rechercher par nom ou matricule..." value={recherche} onChange={(e) => setRecherche(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <label
              title="Importer un fichier Excel ou CSV"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg bg-primary-600 text-white hover:bg-primary-700 focus-within:ring-2 focus-within:ring-primary-500 focus-within:ring-offset-2"
            >
              <Upload size={18} aria-hidden="true" />
              <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" aria-label="Importer un fichier Excel ou CSV" onChange={choisirFichier} />
            </label>
            <IconButton variant="outline" label="Télécharger le modèle" icon={<Download size={18} />} onClick={telechargerModele} />
            <IconButton label="Ajouter un collaborateur" icon={<UserPlus size={18} />} onClick={() => { setNouveau(true); setForm(VIDE); }} />
          </div>
        </div>

        <p className="mb-2 text-sm text-gray-500">{visibles.length} sur {liste.length} collaborateur(s)</p>
        <ul className="divide-y divide-gray-100">
          {visibles.slice(0, 200).map((c) => (
            <li key={c.matricule} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-gray-900">{c.prenom} {c.nom} <span className="text-gray-400">· {c.matricule}</span></p>
                <p className="text-sm text-gray-500">
                  {[c.poste && PROFIL_LABELS[c.poste], c.niveau_seniorite && NIVEAU_SENIORITE_LABELS[c.niveau_seniorite],
                    c.date_integration && `intégré le ${formatDate(c.date_integration)}`].filter(Boolean).join(' · ') || 'Informations incomplètes'}
                </p>
              </div>
              <div className="flex gap-1">
                <IconButton label="Modifier" icon={<Pencil size={18} />} onClick={() => { setNouveau(false); setForm(c); }} />
                <IconButton label="Retirer" icon={<Trash2 size={18} />} onClick={() => supprimer(c)} />
              </div>
            </li>
          ))}
        </ul>
        {visibles.length > 200 && <p className="mt-3 text-sm text-gray-500">200 premiers résultats affichés. Affinez la recherche.</p>}
      </Card>

      <Modal isOpen={apercu !== null} onClose={() => setApercu(null)} title="Vérifier l'import" size="lg">
        <p className="mb-3 text-gray-700">
          <strong>{apercu?.lignes.length}</strong> ligne(s) prête(s). Les matricules déjà présents seront mis à jour.
        </p>
        {apercu && apercu.nouveauxPostes.length > 0 && (
          <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
            <p className="font-semibold">{apercu.nouveauxPostes.length} poste(s) seront créés :</p>
            <ul className="my-2 max-h-40 list-disc overflow-y-auto pl-5">
              {apercu.nouveauxPostes.map((p) => <li key={p.code}>{p.libelle}</li>)}
            </ul>
            <p>Sans question, un poste ne permet pas encore de démarrer une évaluation.</p>
          </div>
        )}
        {apercu && apercu.erreurs.length > 0 && (
          <ul className="mb-4 max-h-48 overflow-y-auto rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
            {apercu.erreurs.map((texte) => <li key={texte}>{texte}</li>)}
          </ul>
        )}
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setApercu(null)}>Annuler</Button>
          <Button onClick={importer} isLoading={enCours} disabled={!apercu?.lignes.length}>Importer</Button>
        </div>
      </Modal>

      <Modal isOpen={form !== null} onClose={() => setForm(null)} title={nouveau ? 'Nouveau collaborateur' : 'Modifier le collaborateur'}>
        {form && (
          <form onSubmit={enregistrer} className="space-y-4">
            <FormInput id="c-mat" label="Matricule" value={form.matricule} disabled={!nouveau} required pattern="[A-Za-z0-9]+" onChange={(e) => modifier({ matricule: e.target.value })} />
            <FormInput id="c-nom" label="Nom" value={form.nom} required onChange={(e) => modifier({ nom: e.target.value })} />
            <FormInput id="c-prenom" label="Prénom" value={form.prenom} required onChange={(e) => modifier({ prenom: e.target.value })} />
            <FormSelect id="c-poste" label="Poste" value={form.poste ?? ''} options={optionsPostes()} onChange={(e) => modifier({ poste: e.target.value || null })} />
            <FormSelect id="c-niveau" label="Niveau" value={form.niveau_seniorite ?? ''} options={optionsNiveaux()} onChange={(e) => modifier({ niveau_seniorite: e.target.value || null })} />
            <FormDatePicker id="c-date" label="Date d'intégration" value={form.date_integration ?? ''} onChange={(e) => modifier({ date_integration: e.target.value || null })} />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="ghost" onClick={() => setForm(null)}>Annuler</Button>
              <Button type="submit">Enregistrer</Button>
            </div>
          </form>
        )}
      </Modal>
    </AdminLayout>
  );
}
