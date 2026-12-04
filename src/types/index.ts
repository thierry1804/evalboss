// Postes et niveaux sont définis dans les référentiels administrables
export type ProfilType = string;
export type NiveauSeniorite = string;

// Types pour les groupes de questions
export type GroupeQuestion = 'soft_skills' | 'hard_skills' | 'performance_projet';

// Types pour le statut d'évaluation
export type StatutEvaluation = 'brouillon' | 'soumise' | 'validee';

// Types pour le niveau IA
export type NiveauIA = 'debutant' | 'intermediaire' | 'avance' | 'expert';

// Interface pour une réponse à une question
export interface Reponse {
  id: string;
  questionId: string;
  groupe: GroupeQuestion;
  question: string;
  categorieIA: boolean;
  noteCollaborateur: number;
  commentaireCollaborateur?: string;
  noteManager?: number;
  commentaireManager?: string;
}

// Interface pour les scores détaillés
export interface ScoreDetail {
  softSkills: number;
  hardSkills: number;
  performanceProjet: number;
  competencesIA: number;
  total: number;
  niveauIA: NiveauIA;
}

// Interface pour les informations collaborateur
export interface Collaborateur {
  matricule: string;
  nom: string;
  prenom: string;
  poste: ProfilType;
  niveauSeniorite: NiveauSeniorite;
  dateIntegration: Date;
  dateDerniereEval?: Date;
}

// Interface pour l'analyse Gemini
export interface AnalyseGemini {
  pointsForts: string[];
  axesAmelioration: string[];
  recommandationsPrioritaires: string[];
  planProgression: string[];
  analyseDetaillee: string;
  dateGeneration: Date;
}

// Interface pour une évaluation complète
export interface Evaluation {
  id: string;
  collaborateur: Collaborateur;
  reponses: Reponse[];
  scores: {
    autoEvaluation: ScoreDetail;
    manager?: ScoreDetail;
  };
  commentaires: {
    collaborateur?: string;
    manager?: string;
  };
  analyseGemini?: AnalyseGemini; // Analyse générée par Gemini
  statut: StatutEvaluation;
  timestamps: {
    creation: Date;
    soumission?: Date;
    validation?: Date;
  };
}

// Interface pour une question dans le catalogue
export interface Question {
  id: string;
  profil: ProfilType;
  groupe: GroupeQuestion;
  question: string;
  categorieIA: boolean;
  coefficient: number;
  ordre: number;
}

// Interface pour les données d'une question dans le formulaire
export interface QuestionForm {
  id: string;
  groupe: GroupeQuestion;
  question: string;
  categorieIA: boolean;
  coefficient: number;
  ordre: number;
}

// Libellés alimentés au démarrage depuis les référentiels (voir lib/referentiels.ts)
export const PROFIL_LABELS: Record<ProfilType, string> = {};
export const NIVEAU_SENIORITE_LABELS: Record<NiveauSeniorite, string> = {};
export const OUTILS_IA_PAR_POSTE: Record<ProfilType, string[]> = {};

// Mappage des niveaux IA pour l'affichage
export const NIVEAU_IA_LABELS: Record<NiveauIA, string> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  avance: 'Avancé',
  expert: 'Expert',
};

// Labels pour les groupes de questions
export const GROUPE_LABELS: Record<GroupeQuestion, string> = {
  soft_skills: 'Soft Skills',
  hard_skills: 'Hard Skills',
  performance_projet: 'Performance Projet',
};

// Labels pour les notes
export const NOTE_LABELS: Record<number, string> = {
  1: 'Insuffisant',
  2: 'À améliorer',
  3: 'Satisfaisant',
  4: 'Bon',
  5: 'Excellent',
};

