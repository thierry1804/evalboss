import { useState, FormEvent, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormInput, FormSelect, FormDatePicker } from '../components/forms';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { useEvaluationStore } from '../store/evaluationStore';
import { collaborateurSchema, validateNoRecentEvaluation } from '../lib/validation';
import { supabase } from '../lib/supabase';
import { PROFIL_LABELS, NIVEAU_SENIORITE_LABELS, ProfilType, NiveauSeniorite } from '../types';
import { validateDateField } from '../lib/validation';
import { formatDateShort } from '../lib/utils';
import { Search, ArrowRight, FileText, AlertCircle, CheckCircle, UserRound, ListChecks, BarChart3 } from 'lucide-react';

const STEPS = [
  { icon: UserRound, title: '1. Identifiez-vous', text: 'Votre matricule suffit si vous avez déjà été évalué.' },
  { icon: ListChecks, title: '2. Auto-évaluez-vous', text: 'Soft skills, hard skills, performance projet et IA.' },
  { icon: BarChart3, title: '3. Consultez vos résultats', text: 'Scores détaillés et pistes de progression.' },
];

const SECTION_TITLE = 'mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500';

export function Home() {
  const navigate = useNavigate();
  const initializeEvaluation = useEvaluationStore((state) => state.initializeEvaluation);
  const evaluationError = useEvaluationStore((state) => state.error);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [draftEvaluation, setDraftEvaluation] = useState<any | null>(null);
  const [isSearchingDraft, setIsSearchingDraft] = useState(false);
  const [showDraftSection, setShowDraftSection] = useState(false);

  const [formData, setFormData] = useState({
    matricule: '',
    nom: '',
    prenom: '',
    poste: '' as ProfilType | '',
    niveauSeniorite: '' as NiveauSeniorite | '',
    dateIntegration: '',
    dateDerniereEval: '',
  });
  const formDataRef = useRef(formData);

  const [isPrefilled, setIsPrefilled] = useState(false);
  const autoFilledFields = useRef<Set<string>>(new Set());
  const latestMatricule = useRef('');

  // Remplit les champs vides (ou déjà pré-remplis) avec les valeurs de l'historique
  const applyPrefill = (values: Record<string, string>) => {
    const previous = autoFilledFields.current;
    const next = new Set<string>();
    const updated: Record<string, string> = { ...formDataRef.current };
    previous.forEach((field) => {
      updated[field] = '';
    });
    Object.entries(values).forEach(([field, value]) => {
      if (value && !updated[field]) {
        updated[field] = value;
        next.add(field);
      }
    });
    autoFilledFields.current = next;
    formDataRef.current = updated as typeof formData;
    setFormData(formDataRef.current);
    setIsPrefilled(next.size > 0);
    setValidationErrors({});
  };

  const prefillFromHistory = async (matricule: string) => {
    const { data, error } = await supabase
      .rpc('prefill_collaborateur', { p_matricule: matricule });

    // Ignorer les réponses arrivées après une nouvelle saisie
    if (latestMatricule.current !== matricule) return;
    if (error) {
      console.error('Erreur lors du pré-remplissage:', error);
      return;
    }
    // La fonction renvoie une liste vide pour un matricule inconnu
    const row: Record<string, string | null> | undefined = data?.[0];
    applyPrefill(
      row
        ? {
            nom: row.nom ?? '',
            prenom: row.prenom ?? '',
            poste: row.poste ?? '',
            niveauSeniorite: row.niveau_seniorite ?? '',
            dateIntegration: row.date_integration ?? '',
            dateDerniereEval: row.date_derniere_eval ?? '',
          }
        : {}
    );
  };

  const handleChange = (field: string, value: string) => {
    autoFilledFields.current.delete(field);
    formDataRef.current = { ...formDataRef.current, [field]: value };
    setFormData(formDataRef.current);
    // Effacer l'erreur pour ce champ
    if (validationErrors[field]) {
      setValidationErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
    setError(null);
    
    if (field === 'matricule') {
      latestMatricule.current = value;
      if (value.length >= 3) {
        prefillFromHistory(value);
      } else {
        applyPrefill({});
      }
    }

    // Si le champ est le matricule et qu'il a au moins 3 caractères, chercher un brouillon
    if (field === 'matricule' && value.length >= 3) {
      searchDraftEvaluation(value);
    } else if (field === 'matricule' && value.length < 3) {
      setDraftEvaluation(null);
      setShowDraftSection(false);
    }
  };

  const searchDraftEvaluation = async (matricule: string) => {
    setIsSearchingDraft(true);
    try {
      const { data, error } = await supabase
        .from('evaluations')
        .select('*')
        .eq('matricule', matricule)
        .eq('statut', 'brouillon')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
        throw error;
      }

      if (data) {
        setDraftEvaluation(data);
        setShowDraftSection(true);
      } else {
        setDraftEvaluation(null);
        setShowDraftSection(false);
      }
    } catch (err: any) {
      console.error('Erreur lors de la recherche de brouillon:', err);
      setDraftEvaluation(null);
      setShowDraftSection(false);
    } finally {
      setIsSearchingDraft(false);
    }
  };

  const continueDraftEvaluation = async () => {
    if (!draftEvaluation) return;
    
    setIsLoading(true);
    try {
      const loadEvaluation = useEvaluationStore.getState().loadEvaluation;
      await loadEvaluation(draftEvaluation.id);
      
      // Attendre un peu pour que le store soit mis à jour
      await new Promise(resolve => setTimeout(resolve, 100));
      const currentEval = useEvaluationStore.getState().currentEvaluation;
      
      if (currentEval) {
        navigate(`/questionnaire/${currentEval.id}`);
      } else {
        setError('Erreur lors du chargement de l\'évaluation');
        setIsLoading(false);
      }
    } catch (err: any) {
      console.error('Erreur lors du chargement:', err);
      setError('Erreur lors du chargement de l\'évaluation');
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setValidationErrors({});

    try {
      // Validation des dates
      let dateIntegration: Date;
      let dateDerniereEval: Date | undefined;

      try {
        dateIntegration = validateDateField(formData.dateIntegration);
      } catch (err: any) {
        setValidationErrors({ dateIntegration: err.message });
        return;
      }

      if (formData.dateDerniereEval) {
        try {
          dateDerniereEval = validateDateField(formData.dateDerniereEval);
        } catch (err: any) {
          setValidationErrors({ dateDerniereEval: err.message });
          return;
        }
      }

      // Validation avec Zod
      const validatedData = collaborateurSchema.parse({
        ...formData,
        poste: formData.poste as ProfilType,
        niveauSeniorite: formData.niveauSeniorite as NiveauSeniorite,
        dateIntegration,
        dateDerniereEval: dateDerniereEval || undefined,
      });

      // Vérification anti-doublon (10 derniers mois) - mais permettre de continuer un brouillon
      setIsLoading(true);
      
      // Si un brouillon existe, on le continue au lieu de créer une nouvelle évaluation
      if (draftEvaluation && draftEvaluation.statut === 'brouillon') {
        await continueDraftEvaluation();
        return;
      }
      
      const validationResult = await validateNoRecentEvaluation(
        validatedData.matricule,
        supabase
      );

      if (!validationResult.valid) {
        setError(validationResult.message || 'Une évaluation existe déjà pour ce matricule');
        setIsLoading(false);
        return;
      }

      // Initialiser l'évaluation
      await initializeEvaluation(validatedData);
      
      // Récupérer l'ID de l'évaluation depuis le store
      // Attendre un peu pour que le store soit mis à jour
      await new Promise(resolve => setTimeout(resolve, 100));
      const currentEval = useEvaluationStore.getState().currentEvaluation;
      if (currentEval) {
        navigate(`/questionnaire/${currentEval.id}`);
      } else {
        setError('Erreur lors de la création de l\'évaluation');
        setIsLoading(false);
      }
    } catch (err: any) {
      console.error('Erreur de validation:', err);
      
      if (err.errors) {
        // Erreurs Zod
        const errors: Record<string, string> = {};
        err.errors.forEach((error: any) => {
          const field = error.path[0];
          errors[field] = error.message;
        });
        setValidationErrors(errors);
      } else {
        setError(err.message || 'Une erreur est survenue lors de la validation');
      }
      setIsLoading(false);
    }
  };

  const profilOptions = Object.entries(PROFIL_LABELS).map(([value, label]) => ({
    value,
    label,
  }));

  const niveauOptions = Object.entries(NIVEAU_SENIORITE_LABELS).map(([value, label]) => ({
    value,
    label,
  }));

  return (
    <div className="min-h-screen bg-gray-50 lg:grid lg:grid-cols-[minmax(320px,2fr)_3fr]">
      {/* Panneau de présentation */}
      <aside className="relative overflow-hidden bg-gradient-to-br from-gray-900 via-primary-900 to-ia-purpleDark px-6 py-10 text-white sm:px-10 lg:sticky lg:top-0 lg:h-screen lg:py-14">
        <div aria-hidden="true" className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-ia-cyan/20 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-ia-purple/30 blur-3xl" />

        <div className="relative mx-auto flex h-full max-w-md flex-col">
          <p className="text-sm font-semibold uppercase tracking-widest text-ia-cyanLight">BOSS · Évaluation 360°</p>

          <div className="mt-8 lg:my-auto">
            <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Évaluation des compétences</h1>
            <p className="mt-4 text-base text-primary-100">
              Faites le point sur vos compétences professionnelles et sur votre usage de l'Intelligence Artificielle.
            </p>

            <ol className="mt-10 hidden space-y-6 lg:block">
              {STEPS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold">{title}</p>
                    <p className="text-sm text-primary-200">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </aside>

      {/* Formulaire */}
      <main className="px-4 py-8 sm:px-8 lg:flex lg:flex-col lg:justify-center lg:py-14">
        <div className="mx-auto w-full max-w-2xl">
          {/* Section pour continuer un brouillon */}
          {showDraftSection && draftEvaluation && (
            <Card className="mb-6 rounded-2xl border border-primary-200 bg-primary-50 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <FileText className="text-primary-600" size={20} aria-hidden="true" />
                    <h3 className="font-semibold text-gray-900">Évaluation en cours</h3>
                    <Badge variant="info">Brouillon</Badge>
                  </div>
                  <p className="text-sm text-gray-600">
                    Matricule <strong>{draftEvaluation.matricule}</strong>, créée le{' '}
                    {formatDateShort(draftEvaluation.created_at)}, mise à jour le{' '}
                    {formatDateShort(draftEvaluation.updated_at)}.
                  </p>
                </div>
                <Button type="button" onClick={continueDraftEvaluation} isLoading={isLoading} className="shrink-0">
                  Continuer
                  <ArrowRight size={16} className="ml-2" aria-hidden="true" />
                </Button>
              </div>
            </Card>
          )}

          <Card className="rounded-2xl border border-gray-200 p-6 shadow-xl shadow-gray-200/60 sm:p-8">
            <form onSubmit={handleSubmit} className="space-y-8">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Vos informations</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Saisissez votre matricule : vos informations connues se remplissent automatiquement.
                </p>
              </div>

              {(error || evaluationError) && (
                <div role="alert" className="flex gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{error || evaluationError}</span>
                </div>
              )}

              <section>
                <div className="relative">
                  <FormInput
                    id="matricule"
                    label="Matricule"
                    value={formData.matricule}
                    onChange={(e) => handleChange('matricule', e.target.value)}
                    error={validationErrors.matricule}
                    required
                    placeholder="ABC123"
                    autoFocus
                    autoComplete="off"
                    className="py-3 pl-11 text-lg font-medium tracking-wide"
                  />
                  <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-[2.55rem] text-gray-400" />
                  {isSearchingDraft && (
                    <div className="absolute right-4 top-[2.6rem]">
                      <div className="h-4 w-4 animate-spin rounded-full border-b-2 border-primary-600" />
                    </div>
                  )}
                </div>

                {isPrefilled && (
                  <div role="status" className="mt-3 flex gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
                    <CheckCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>Informations reprises de votre dernière évaluation. Vérifiez le poste et le niveau de séniorité.</span>
                  </div>
                )}
              </section>

              <fieldset>
                <legend className={SECTION_TITLE}>Identité et poste</legend>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <FormInput
                    id="nom"
                    label="Nom"
                    value={formData.nom}
                    onChange={(e) => handleChange('nom', e.target.value)}
                    error={validationErrors.nom}
                    required
                  />
                  <FormInput
                    id="prenom"
                    label="Prénom"
                    value={formData.prenom}
                    onChange={(e) => handleChange('prenom', e.target.value)}
                    error={validationErrors.prenom}
                    required
                  />
                  <FormSelect
                    id="poste"
                    label="Poste"
                    value={formData.poste}
                    onChange={(e) => handleChange('poste', e.target.value)}
                    error={validationErrors.poste}
                    options={profilOptions}
                    required
                  />
                  <FormSelect
                    id="niveauSeniorite"
                    label="Niveau de séniorité"
                    value={formData.niveauSeniorite}
                    onChange={(e) => handleChange('niveauSeniorite', e.target.value)}
                    error={validationErrors.niveauSeniorite}
                    options={niveauOptions}
                    required
                  />
                </div>
              </fieldset>

              <fieldset>
                <legend className={SECTION_TITLE}>Parcours</legend>
                <div className="grid grid-cols-1 items-end gap-5 sm:grid-cols-2">
                  <FormDatePicker
                    id="dateIntegration"
                    label="Date d'intégration"
                    value={formData.dateIntegration}
                    onChange={(e) => handleChange('dateIntegration', e.target.value)}
                    error={validationErrors.dateIntegration}
                    required
                  />
                  <FormDatePicker
                    id="dateDerniereEval"
                    label="Dernière évaluation (optionnel)"
                    value={formData.dateDerniereEval}
                    onChange={(e) => handleChange('dateDerniereEval', e.target.value)}
                    error={validationErrors.dateDerniereEval}
                  />
                </div>
              </fieldset>

              <Button type="submit" isLoading={isLoading} size="lg" className="w-full rounded-xl shadow-lg shadow-primary-600/25">
                Commencer l'évaluation
                <ArrowRight size={18} className="ml-2" aria-hidden="true" />
              </Button>
            </form>
          </Card>

          <p className="mt-5 text-center text-sm text-gray-500">
            Votre évaluation est enregistrée en brouillon : vous pourrez la reprendre à tout moment.
          </p>
        </div>
      </main>
    </div>
  );
}
