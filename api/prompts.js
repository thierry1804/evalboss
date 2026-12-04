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

Réponds UNIQUEMENT avec le commentaire, sans préambule ni mise en forme.`;
}
