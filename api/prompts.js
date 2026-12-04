// Consignes envoyées au modèle. Construites côté serveur à partir des données en base.
const NIVEAUX_IA = { debutant: 'Débutant', intermediaire: 'Intermédiaire', avance: 'Avancé', expert: 'Expert' };
const GROUPES = [['soft_skills', 'Soft Skills'], ['hard_skills', 'Hard Skills'], ['performance_projet', 'Performance Projet']];

const moyenne = (liste, champ) => {
  const notes = liste.map((r) => r[champ]).filter((n) => n >= 1);
  return notes.length ? Math.round((notes.reduce((a, b) => a + b, 0) / notes.length) * 20 * 10) / 10 : 0;
};

export function scores(reponses, champ) {
  const [soft, hard, perf] = GROUPES.map(([g]) => moyenne(reponses.filter((r) => r.groupe === g), champ));
  const ia = moyenne(reponses.filter((r) => r.categorieIA), champ);
  const niveau = ia >= 80 ? 'expert' : ia >= 60 ? 'avance' : ia >= 40 ? 'intermediaire' : 'debutant';
  return { soft, hard, perf, ia, total: Math.round(((soft + hard + perf) / 3) * 10) / 10, niveau: NIVEAUX_IA[niveau] };
}

const resume = (s) =>
  `Total ${s.total}% | Soft Skills ${s.soft}% | Hard Skills ${s.hard}% | Performance Projet ${s.perf}% | Compétences IA ${s.ia}% (${s.niveau})`;

function lignes(reponses, avecManager) {
  return GROUPES.map(([g, titre]) => {
    const items = reponses.filter((r) => r.groupe === g).map((r, i) => {
      let l = `${i + 1}. ${r.question}${r.categorieIA ? ' [IA]' : ''} - Auto : ${r.noteCollaborateur}/5`;
      if (r.commentaireCollaborateur) l += ` (commentaire : "${r.commentaireCollaborateur}")`;
      if (avecManager && r.noteManager !== undefined) {
        l += ` - Manager : ${r.noteManager}/5`;
        if (r.commentaireManager) l += ` (commentaire : "${r.commentaireManager}")`;
      }
      return l;
    });
    return `**${titre}**\n${items.join('\n')}`;
  }).join('\n\n');
}

const contexte = (e, poste, niveau) => `- Poste : ${poste}\n- Niveau de séniorité : ${niveau}\n- Auto-évaluation : ${resume(scores(e.reponses, 'noteCollaborateur'))}`;

// Consignes modifiables dans Administration > IA. Les données et le format de réponse restent imposés.
export const CONSIGNES_ANALYSE = `- Sois spécifique et concret, adapte-toi au poste et au niveau de séniorité
- Prends en compte tous les commentaires
- Écris en français et adresse-toi au collaborateur à la 2ème personne du singulier`;

export const CONSIGNES_COMMENTAIRE = `- 1000 caractères maximum, paragraphes courts, tutoiement
- Reconnais les forces, explique les écarts de plus d'un point, propose 2 à 3 axes d'amélioration
- Ton professionnel et encourageant`;

export function promptAnalyse(e, poste, niveau, consignes) {
  return `Tu es un expert en évaluation de compétences. Analyse cette auto-évaluation.

**Contexte**
${contexte(e, poste, niveau)}

${lignes(e.reponses, false)}
${e.commentaires?.collaborateur ? `\n**Commentaire final du collaborateur :**\n${e.commentaires.collaborateur}` : ''}

**Instructions**
${consignes || CONSIGNES_ANALYSE}

Réponds UNIQUEMENT avec ce JSON :
{"pointsForts": [3 à 5 textes], "axesAmelioration": [3 à 5 textes], "recommandationsPrioritaires": [3 à 5 textes], "planProgression": [étapes sur 6 à 12 mois], "analyseDetaillee": "2 à 3 paragraphes"}`;
}

export function promptCommentaire(e, reponses, poste, niveau, existant, consignes) {
  return `Tu aides un manager à rédiger le commentaire d'évaluation de ${e.prenom} ${e.nom}.

**Contexte**
${contexte(e, poste, niveau)}
- Évaluation manager : ${resume(scores(reponses, 'noteManager'))}

${lignes(reponses, true)}
${e.commentaires?.collaborateur ? `\n**Commentaire final du collaborateur :**\n${e.commentaires.collaborateur}` : ''}
${existant ? `\n**Commentaire actuel du manager, à améliorer :**\n${existant}` : ''}

**Instructions**
${consignes || CONSIGNES_COMMENTAIRE}

Réponds UNIQUEMENT avec le commentaire, sans préambule ni mise en forme. Il doit tenir en 900 caractères et se terminer par une phrase complète.`;
}

export function promptQuestionnaire({ poste, outils, base, memePoste, volumes, fiche, veille, recherche, date }) {
  const existant = GROUPES.map(([g, titre]) => {
    const items = base.filter((q) => q.groupe === g).map((q) => `${q.ref} | ${q.question}${q.categorie_ia ? ' [IA]' : ''}`);
    return `**${titre}** (${g})\n${items.join('\n') || '(aucune question)'}`;
  }).join('\n\n');

  return `Tu conçois le questionnaire annuel d'auto-évaluation des compétences pour le poste « ${poste} » dans une entreprise de services numériques. Nous sommes le ${date}.

**Questionnaire ${memePoste ? 'en vigueur' : base.length ? "d'un poste voisin, à adapter" : 'à créer'}**
${base.length ? existant : '(aucun)'}
${fiche ? `\n**Fiche de poste :**\n${fiche}\n` : ''}${veille ? `\n**Notes de veille de l'entreprise :**\n${veille}\n` : ''}${outils.length ? `\n**Outils IA retenus par l'entreprise :** ${outils.join(', ')}\n` : ''}
**Règles**
- Environ ${volumes.soft_skills} questions soft_skills, ${volumes.hard_skills} hard_skills, ${volumes.performance_projet} performance_projet
- Chaque question désigne une compétence observable, notée de 1 à 5, en une ligne (150 caractères maximum), en français, sans point d'interrogation
- Une seule compétence par question : jamais deux sujets réunis par « et »
- Aucune compétence évaluée deux fois, y compris d'une rubrique à l'autre
- Évaluation complète : couvre toutes les activités de la fiche de poste, la sécurité, la confidentialité des données et la vérification des résultats produits par l'IA
- Formule des compétences notables à tout niveau de séniorité, sans technologie trop pointue
- Une question qui change de sujet est une nouvelle question (reference : null) ; reference ne sert qu'à une reformulation de la même compétence
- Ne retire une question existante que si elle est obsolète ou en doublon
- categorieIA vaut true uniquement si la compétence porte sur l'intelligence artificielle
- ${memePoste ? 'Conserve à l\'identique les questions soft_skills et performance_projet toujours pertinentes, pour permettre la comparaison d\'une année à l\'autre' : 'Adapte précisément chaque question au poste'}
- Actualise les hard_skills selon l'état présent du métier et des outils d'intelligence artificielle${recherche ? ' : recherche sur le web les évolutions récentes avant de répondre' : ''}
- Au moins un tiers des hard_skills portent sur l'IA (categorieIA : true)
- N'invente aucun nom d'outil ; privilégie la compétence plutôt que la marque

Réponds UNIQUEMENT avec ce JSON :
{"synthese": "3 phrases sur les principaux changements et leur raison",
 "questions": [{"reference": "R3 si la question reprend ou reformule la question R3, sinon null", "groupe": "soft_skills | hard_skills | performance_projet", "question": "texte", "categorieIA": false, "motif": "raison courte si nouvelle ou modifiée, sinon vide"}]}`;
}

export function promptFiche({ poste, outils, questions, actuelle, contexte, recherche, date }) {
  return `Tu rédiges la fiche de poste « ${poste} » d'une entreprise de services numériques. Nous sommes le ${date}.
${contexte ? `\n**Contexte donné par l'entreprise (prioritaire) :**\n${contexte}\n` : ''}${actuelle ? `\n**Fiche actuelle, à actualiser en conservant ce qui reste valable :**\n${actuelle}\n` : ''}${outils.length ? `\n**Outils IA retenus par l'entreprise :** ${outils.join(', ')}\n` : ''}${questions.length ? `\n**Compétences actuellement évaluées sur ce poste :**\n${questions.map((q) => `- ${q}`).join('\n')}\n` : ''}
**Rubriques attendues, dans cet ordre**
Mission, Activités principales, Compétences techniques, Compétences IA attendues, Savoir-être, Indicateurs de performance

**Règles**
- En français, 3500 caractères maximum, texte simple : un titre de rubrique par ligne, puis des puces commençant par « - »
- Pas de mise en forme Markdown (ni #, ni **)
- N'invente ni nom d'entreprise, ni salaire, ni diplôme obligatoire, ni information sur l'organisation absente du contexte
- Décris l'usage de l'intelligence artificielle tel qu'il est aujourd'hui pour ce métier${recherche ? ' : recherche sur le web les évolutions récentes avant de répondre' : ''}

Réponds UNIQUEMENT avec la fiche.`;
}
