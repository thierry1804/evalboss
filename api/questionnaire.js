// Contrôle de la réponse du modèle avant création d'un brouillon : rien n'est repris sans vérification.
const GROUPES = { soft_skills: 5, hard_skills: 10, performance_projet: 10 };
export const VOLUMES = { soft_skills: 10, hard_skills: 20, performance_projet: 10 };

const normaliser = (t) => t.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '');

export function lireProposition(sortie, base) {
  const json = JSON.parse(sortie.slice(sortie.indexOf('{'), sortie.lastIndexOf('}') + 1));
  const parRef = new Map(base.map((q) => [q.ref, q]));
  const vus = new Set();
  const repris = new Set();
  const ordres = { soft_skills: 0, hard_skills: 0, performance_projet: 0 };
  const questions = [];

  for (const q of Array.isArray(json.questions) ? json.questions : []) {
    const groupe = q?.groupe;
    const texte = String(q?.question ?? '').replace(/\s+/g, ' ').trim();
    if (!Object.hasOwn(GROUPES, groupe) || texte.length < 5 || texte.length > 300) continue;
    if (vus.has(normaliser(texte)) || ordres[groupe] >= 30) continue;
    vus.add(normaliser(texte));
    // Le lien avec la question d'origine n'est gardé que dans la même rubrique et une seule fois
    const origine = parRef.get(q.reference);
    const lien = origine && origine.groupe === groupe && !repris.has(origine.ref) ? origine : null;
    if (lien) repris.add(lien.ref);
    questions.push({
      groupe,
      question: texte,
      categorie_ia: q.categorieIA === true,
      coefficient: GROUPES[groupe],
      ordre: ++ordres[groupe],
      reference: lien?.reference ?? null,
      motif: String(q.motif ?? '').trim().slice(0, 300) || null,
    });
  }
  if (Object.values(ordres).some((n) => n < 3)) throw new Error('Proposition incomplète : relancez la génération');
  return { questions, synthese: String(json.synthese ?? '').slice(0, 1500) };
}
