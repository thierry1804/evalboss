import jsPDF from 'jspdf';
import { Evaluation, Reponse, ScoreDetail, GroupeQuestion } from '../types';
import { calculateAnciennete, formatDate } from './utils';
import { PROFIL_LABELS, NIVEAU_SENIORITE_LABELS, NIVEAU_IA_LABELS, GROUPE_LABELS, NOTE_LABELS } from '../types';
import { generateRecommendations, generateAnalyseCompetencesDefault, AnalyseCompetences } from './recommendations';

type RGB = [number, number, number];
const C = {
  nuit: [15, 23, 42] as RGB,
  texte: [30, 41, 59] as RGB,
  gris: [100, 116, 139] as RGB,
  trait: [226, 232, 240] as RGB,
  fond: [248, 250, 252] as RGB,
  auto: [37, 99, 235] as RGB,
  manager: [124, 58, 237] as RGB,
  cyan: [34, 211, 238] as RGB,
  vert: [22, 163, 74] as RGB,
  ambre: [217, 119, 6] as RGB,
  rouge: [220, 38, 38] as RGB,
  blanc: [255, 255, 255] as RGB,
};

const MARGE = 15;
const HAUT = 20; // début du contenu à partir de la page 2
const BAS = 18; // réservé au pied de page
const GROUPES: GroupeQuestion[] = ['soft_skills', 'hard_skills', 'performance_projet'];

// Les polices intégrées au PDF ne couvrent que le jeu Windows-1252 : tout autre caractère déforme la ligne
const net = (t: string) =>
  String(t ?? '')
    .replace(/\*\*|__|`/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/[→⇒]/g, '->')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[  -  ]/g, ' ')
    .replace(/[‐-‒−]/g, '-')
    .replace(/[^\n\x20-\x7e\xa1-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();

const pct = (v: number) => `${v.toFixed(1).replace('.', ',')} %`;
const ecartTexte = (d: number) => (Math.abs(d) < 0.05 ? '0' : `${d > 0 ? '+' : ''}${d.toFixed(1).replace('.', ',')}`);
const clair = ([r, g, b]: RGB, part = 0.9): RGB => [r, g, b].map((v) => Math.round(v + (255 - v) * part)) as RGB;

export function construirePDF(evaluation: Evaluation, analyse?: AnalyseCompetences) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const L = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const W = L - 2 * MARGE;
  let y = MARGE;

  const collab = evaluation.collaborateur;
  const nomComplet = net(`${collab.prenom} ${collab.nom}`);
  const poste = net(PROFIL_LABELS[collab.poste] ?? collab.poste);
  const niveau = net(NIVEAU_SENIORITE_LABELS[collab.niveauSeniorite] ?? collab.niveauSeniorite);
  const dateEval = evaluation.timestamps.soumission || evaluation.timestamps.creation;
  const auto = evaluation.scores.autoEvaluation;
  const mgr = evaluation.scores.manager;
  const avecNotesManager = evaluation.reponses.some((r) => r.noteManager);

  const style = (taille: number, couleur: RGB = C.texte, graisse: 'normal' | 'bold' | 'italic' = 'normal') => {
    doc.setFont('helvetica', graisse);
    doc.setFontSize(taille);
    doc.setTextColor(...couleur);
  };
  const bloc = (x: number, yy: number, w: number, h: number, couleur: RGB, rayon = 2) => {
    doc.setFillColor(...couleur);
    doc.roundedRect(x, yy, w, h, rayon, rayon, 'F');
  };
  const trait = (yy: number, x1 = MARGE, x2 = L - MARGE) => {
    doc.setDrawColor(...C.trait);
    doc.setLineWidth(0.25);
    doc.line(x1, yy, x2, yy);
  };
  const lignes = (texte: string, largeur: number, taille: number, graisse: 'normal' | 'bold' | 'italic' = 'normal'): string[] => {
    style(taille, C.texte, graisse);
    return doc.splitTextToSize(net(texte), largeur);
  };
  const nouvellePage = () => {
    doc.addPage();
    y = HAUT;
  };
  /** Passe à la page suivante si la hauteur demandée ne tient plus. */
  const reserver = (h: number) => {
    if (y + h <= H - BAS) return false;
    nouvellePage();
    return true;
  };

  const section = (titre: string, couleur: RGB = C.auto, suite = 20) => {
    reserver(12 + suite);
    bloc(MARGE, y, 1.4, 6, couleur, 0.5);
    style(13, C.nuit, 'bold');
    doc.text(titre, MARGE + 4, y + 4.8);
    y += 11;
  };

  const paragraphes = (texte: string, x = MARGE, largeur = W, taille = 9.5, couleur: RGB = C.texte) => {
    net(texte)
      .split(/\n+/)
      .filter(Boolean)
      .forEach((p) => {
        const ls = lignes(p, largeur, taille);
        ls.forEach((l) => {
          reserver(4.8);
          style(taille, couleur);
          doc.text(l, x, y + 3.4);
          y += 4.8;
        });
        y += 2.4;
      });
  };

  /** Liste à puces ou numérotée ; un « Titre : texte » met le titre en évidence. */
  const liste = (elements: string[], couleur: RGB, numerotee = false) => {
    elements.forEach((brut, i) => {
      const texte = net(brut).replace(/^(\d+[.)]|[-•])\s*/, '');
      const m = texte.match(/^([^:]{3,80}?) ?: (.+)$/s);
      const x = MARGE + 8;
      const titre = m ? lignes(m[1], W - 8, 9.5, 'bold') : [];
      const corps = lignes(m ? m[2] : texte, W - 8, 9.5);
      const h = (titre.length + corps.length) * 4.6 + 3;
      reserver(Math.min(h, 60));
      if (numerotee) {
        doc.setFillColor(...couleur);
        doc.circle(MARGE + 2.6, y + 2.2, 2.6, 'F');
        style(7.5, C.blanc, 'bold');
        doc.text(String(i + 1), MARGE + 2.6, y + 3.15, { align: 'center' });
      } else {
        doc.setFillColor(...couleur);
        doc.circle(MARGE + 2.6, y + 2.2, 0.9, 'F');
      }
      [...titre.map((l) => [l, 'bold'] as const), ...corps.map((l) => [l, 'normal'] as const)].forEach(([l, g]) => {
        reserver(4.6);
        style(9.5, C.texte, g);
        doc.text(l, x, y + 3.2);
        y += 4.6;
      });
      y += 3;
    });
    y += 2;
  };

  const etiquette = (texte: string, x: number, yy: number, couleur: RGB, taille = 8) => {
    style(taille, couleur, 'bold');
    const w = doc.getTextWidth(texte) + 5;
    bloc(x, yy, w, 5.4, clair(couleur), 2.7);
    doc.text(texte, x + 2.5, yy + 3.8);
    return w;
  };

  // ---------- Bandeau de couverture ----------
  doc.setFillColor(...C.nuit);
  doc.rect(0, 0, L, 44, 'F');
  [C.auto, [79, 70, 229] as RGB, C.manager].forEach((c, i) => {
    doc.setFillColor(...c);
    doc.rect((L / 3) * i, 44, L / 3 + 0.5, 1.6, 'F');
  });
  style(9, C.cyan, 'bold');
  doc.text('BOSS · ÉVALUATION 360°', MARGE, 13);
  style(21, C.blanc, 'bold');
  doc.text((doc.splitTextToSize(nomComplet, 125) as string[])[0], MARGE, 25);
  style(11, [219, 234, 254]);
  doc.text(`${poste} · ${niveau}`, MARGE, 33);
  style(8, [148, 163, 184]);
  doc.text("Date de l'évaluation", L - MARGE, 13, { align: 'right' });
  style(11, C.blanc, 'bold');
  doc.text(net(formatDate(dateEval)), L - MARGE, 19, { align: 'right' });
  const statut = mgr ? 'Évaluée par le manager' : evaluation.statut === 'brouillon' ? 'Brouillon' : 'Auto-évaluation soumise';
  style(8, C.cyan, 'bold');
  doc.text(statut, L - MARGE, 33, { align: 'right' });
  y = 53;

  // Identité
  const infos = [
    ['Matricule', collab.matricule],
    ["Date d'intégration", formatDate(collab.dateIntegration)],
    ['Ancienneté', calculateAnciennete(collab.dateIntegration)],
    ['Évaluation précédente', collab.dateDerniereEval ? formatDate(collab.dateDerniereEval) : '—'],
  ];
  bloc(MARGE, y, W, 15, C.fond);
  infos.forEach(([libelle, valeur], i) => {
    const x = MARGE + 4 + (W / 4) * i;
    style(7.5, C.gris);
    doc.text(libelle, x, y + 5.5);
    style(9.5, C.texte, 'bold');
    doc.text(net(valeur), x, y + 11);
  });
  y += 22;

  // ---------- Vue d'ensemble ----------
  section("Vue d'ensemble", C.auto, 90);
  const cartes: [string, string, string, RGB][] = [
    ['Score auto-évaluation', pct(auto.total), `Niveau IA : ${NIVEAU_IA_LABELS[auto.niveauIA]}`, C.auto],
  ];
  if (mgr) {
    cartes.push(['Score manager', pct(mgr.total), `Niveau IA : ${NIVEAU_IA_LABELS[mgr.niveauIA]}`, C.manager]);
    const d = mgr.total - auto.total;
    cartes.push(['Écart manager / auto', `${ecartTexte(d)} pts`, Math.abs(d) < 5 ? 'Perceptions proches' : d > 0 ? 'Auto-évaluation plus sévère' : 'Auto-évaluation plus favorable', C.nuit]);
  } else {
    cartes.push(['Compétences IA', pct(auto.competencesIA), `Niveau ${NIVEAU_IA_LABELS[auto.niveauIA]}`, C.manager]);
    cartes.push(['Questions notées', `${evaluation.reponses.filter((r) => r.noteCollaborateur >= 1).length} / ${evaluation.reponses.length}`, 'Échelle de 1 à 5', C.nuit]);
  }
  const lc = (W - 8) / 3;
  cartes.forEach(([titre, valeur, detail, couleur], i) => {
    const x = MARGE + (lc + 4) * i;
    bloc(x, y, lc, 25, clair(couleur, 0.93));
    bloc(x, y, lc, 1.2, couleur, 0.5);
    style(8, C.gris);
    doc.text(titre, x + 4, y + 7);
    style(19, couleur, 'bold');
    doc.text(valeur, x + 4, y + 16);
    style(8, C.texte);
    doc.text(detail, x + 4, y + 21.5);
  });
  y += 33;

  // Barres par rubrique
  const rubriques: [string, keyof ScoreDetail][] = [
    ['Soft Skills', 'softSkills'],
    ['Hard Skills', 'hardSkills'],
    ['Performance Projet', 'performanceProjet'],
    ['Compétences IA', 'competencesIA'],
  ];
  const xBarre = MARGE + 44;
  const lBarre = W - 44 - (mgr ? 38 : 20);
  rubriques.forEach(([libelle, cle]) => {
    const series: [number, RGB][] = [[auto[cle] as number, C.auto]];
    if (mgr) series.push([mgr[cle] as number, C.manager]);
    const h = series.length * 5.4 + 5;
    reserver(h);
    style(9.5, C.texte, 'bold');
    doc.text(libelle, MARGE, y + (mgr ? 6 : 3.4));
    series.forEach(([v, couleur], i) => {
      const yy = y + i * 5.4;
      bloc(xBarre, yy, lBarre, 3.8, C.trait, 1.9);
      if (v > 0) bloc(xBarre, yy, Math.max((lBarre * Math.min(v, 100)) / 100, 3.8), 3.8, couleur, 1.9);
      style(8.5, couleur, 'bold');
      doc.text(pct(v), xBarre + lBarre + 18, yy + 3.1, { align: 'right' });
    });
    if (mgr) {
      const d = (mgr[cle] as number) - (auto[cle] as number);
      style(8, Math.abs(d) < 5 ? C.gris : d > 0 ? C.vert : C.rouge, 'bold');
      doc.text(ecartTexte(d), L - MARGE, y + 5.8, { align: 'right' });
    }
    y += h;
  });
  if (mgr) {
    bloc(xBarre, y, 3, 3, C.auto, 0.6);
    style(8, C.gris);
    doc.text('Auto-évaluation', xBarre + 5, y + 2.5);
    bloc(xBarre + 34, y, 3, 3, C.manager, 0.6);
    style(8, C.gris);
    doc.text('Manager', xBarre + 39, y + 2.5);
    y += 6;
  }
  y += 6;

  // ---------- Synthèse ----------
  const gemini = evaluation.analyseGemini;
  const donnees: AnalyseCompetences = analyse ?? gemini ?? generateAnalyseCompetencesDefault(auto);
  const recommandations = generateRecommendations(collab.poste, auto);
  if (donnees.pointsForts.length) {
    section('Points forts', C.vert);
    liste(donnees.pointsForts, C.vert);
  }
  if (donnees.axesAmelioration.length) {
    section("Axes d'amélioration", C.ambre);
    liste(donnees.axesAmelioration, C.ambre);
  }
  if (donnees.recommandationsPrioritaires.length) {
    section('Recommandations prioritaires', C.auto);
    liste(donnees.recommandationsPrioritaires, C.auto, true);
  }
  const plan = gemini?.planProgression?.length ? gemini.planProgression : recommandations.planProgression;
  if (plan.length) {
    section('Plan de progression (6 à 12 mois)', C.manager);
    liste(plan, C.manager, true);
  }
  if (donnees.analyseDetaillee) {
    section('Analyse détaillée', C.auto);
    paragraphes(donnees.analyseDetaillee);
    if (gemini || analyse?.analyseDetaillee) {
      reserver(5);
      style(7.5, C.gris, 'italic');
      doc.text(`Analyse produite par IA à partir de l'auto-évaluation${gemini?.dateGeneration ? ` le ${net(formatDate(gemini.dateGeneration))}` : ''}, à relire avec le manager.`, MARGE, y + 2.5);
      y += 7;
    }
    y += 2;
  }
  if (recommandations.outils.length) {
    section('Outils IA recommandés pour le poste', C.manager, 12);
    let x = MARGE;
    recommandations.outils.slice(0, 8).forEach((outil) => {
      const texte = net(outil);
      style(8.5, C.manager, 'bold');
      if (x + doc.getTextWidth(texte) + 5 > L - MARGE) {
        x = MARGE;
        y += 7.5;
        reserver(7);
      }
      x += etiquette(texte, x, y, C.manager, 8.5) + 2.5;
    });
    y += 13;
  }

  // ---------- Écarts significatifs ----------
  const ecarts = evaluation.reponses
    .filter((r) => r.noteManager && r.noteCollaborateur >= 1 && Math.abs(r.noteManager - r.noteCollaborateur) > 1)
    .sort((a, b) => Math.abs(b.noteManager! - b.noteCollaborateur) - Math.abs(a.noteManager! - a.noteCollaborateur));
  if (ecarts.length) {
    section('Écarts significatifs (plus d’un point)', C.rouge);
    ecarts.slice(0, 10).forEach((r) => {
      const ls = lignes(r.question, W - 42, 9);
      const h = ls.length * 4.4 + 4;
      reserver(h);
      style(9);
      ls.forEach((l, i) => doc.text(l, MARGE, y + 3.2 + i * 4.4));
      style(9, C.auto, 'bold');
      doc.text(`Auto ${r.noteCollaborateur}`, L - MARGE - 36, y + 3.2);
      style(9, C.manager, 'bold');
      doc.text(`Manager ${r.noteManager}`, L - MARGE, y + 3.2, { align: 'right' });
      y += h;
      trait(y - 1.8);
    });
    y += 6;
  }

  // ---------- Commentaires généraux ----------
  const commentaires: [string, string | undefined, RGB][] = [
    ['Commentaire du collaborateur', evaluation.commentaires?.collaborateur, C.auto],
    ['Commentaire du manager', evaluation.commentaires?.manager, C.manager],
  ];
  commentaires.forEach(([titre, texte, couleur]) => {
    if (!texte || !net(texte)) return;
    // Un commentaire qui tient sur une page n'est pas coupé
    const hauteur = lignes(texte, W - 8, 9.5).length * 4.8 + 8;
    section(titre, couleur, hauteur < 150 ? hauteur : 14);
    const debut = { page: doc.getNumberOfPages(), y };
    y += 2;
    paragraphes(texte, MARGE + 5, W - 8);
    // Filet latéral, sur la partie tenant sur la page courante
    const haut = doc.getNumberOfPages() === debut.page ? debut.y : HAUT;
    bloc(MARGE, haut, 1, Math.max(y - haut - 1.5, 4), clair(couleur, 0.6), 0.5);
    y += 4;
  });

  // ---------- Détail des réponses ----------
  // Nouvelle page, sauf si la page courante est encore largement libre
  if (y > H * 0.45) nouvellePage();
  section('Détail des réponses', C.auto, 30);
  style(8, C.gris);
  doc.text(`Échelle : ${Object.entries(NOTE_LABELS).map(([n, l]) => `${n} ${l}`).join('   ·   ')}`, MARGE, y);
  y += 7;

  const colAuto = L - MARGE - (avecNotesManager ? 48 : 24);
  const colMgr = L - MARGE - 24;
  const lQuestion = colAuto - MARGE - 14;

  const note = (v: number | undefined, x: number, yy: number, couleur: RGB) => {
    if (!v || v < 1) {
      style(8.5, C.gris);
      doc.text('—', x + 11, yy + 3.2, { align: 'center' });
      return;
    }
    for (let i = 0; i < 5; i++) bloc(x + i * 3.5, yy + 0.7, 2.8, 2.8, i < v ? couleur : C.trait, 0.6);
    style(8.5, couleur, 'bold');
    doc.text(String(v), x + 19, yy + 3.2);
  };

  const enTete = (titre: string, suite: boolean) => {
    bloc(MARGE, y, W, 8, C.nuit, 1.5);
    style(9.5, C.blanc, 'bold');
    doc.text(suite ? `${titre} (suite)` : titre, MARGE + 3, y + 5.4);
    style(8, C.blanc, 'bold');
    doc.text('Auto', colAuto, y + 5.3);
    if (avecNotesManager) doc.text('Manager', colMgr, y + 5.3);
    y += 10;
  };

  GROUPES.forEach((groupe) => {
    const reponses = evaluation.reponses.filter((r) => r.groupe === groupe);
    if (!reponses.length) return;
    const titre = `${GROUPE_LABELS[groupe]} · ${reponses.length} compétences`;
    reserver(30);
    enTete(titre, false);

    reponses.forEach((r: Reponse, i) => {
      const question = lignes(r.question, lQuestion - (r.categorieIA ? 9 : 0), 9);
      const remarques = ([['Collaborateur', r.commentaireCollaborateur, C.auto], ['Manager', r.commentaireManager, C.manager]] as const)
        .filter(([, t]) => t && net(t))
        .map(([qui, t, couleur]) => ({ ls: lignes(`${qui} : ${t}`, W - 14, 8, 'italic'), couleur }));
      const h = question.length * 4.4 + remarques.reduce((s, c) => s + c.ls.length * 3.9 + 1, 0) + 3.4;
      if (reserver(h)) enTete(titre, true);
      if (i % 2 === 0) bloc(MARGE, y - 1.2, W, h, C.fond, 1);
      style(8, C.gris);
      doc.text(`${i + 1}.`, MARGE + 7, y + 3.1, { align: 'right' });
      style(9);
      question.forEach((l, j) => doc.text(l, MARGE + 9, y + 3.1 + j * 4.4));
      if (r.categorieIA) etiquette('IA', colAuto - 11, y - 0.4, C.manager, 7);
      note(r.noteCollaborateur, colAuto, y, C.auto);
      if (avecNotesManager) note(r.noteManager, colMgr, y, C.manager);
      y += question.length * 4.4;
      remarques.forEach((c) => {
        y += 1;
        style(8, c.couleur, 'italic');
        c.ls.forEach((l) => {
          doc.text(l, MARGE + 9, y + 2.9);
          y += 3.9;
        });
      });
      y += 3.4;
    });
    y += 5;
  });

  // ---------- En-têtes et pieds de page ----------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    if (p > 1) {
      style(8, C.auto, 'bold');
      doc.text('BOSS · ÉVALUATION 360°', MARGE, 10);
      style(8, C.gris);
      doc.text(`${nomComplet} · ${poste} · ${net(formatDate(dateEval))}`, L - MARGE, 10, { align: 'right' });
      trait(13);
    }
    trait(H - 13);
    style(7.5, C.gris);
    doc.text('Document confidentiel', MARGE, H - 8);
    doc.text(`Page ${p} sur ${pages}`, L - MARGE, H - 8, { align: 'right' });
  }
  doc.setProperties({ title: `Évaluation ${nomComplet}`, subject: poste });
  return doc;
}

export async function exportEvaluationToPDF(evaluation: Evaluation, analyse?: AnalyseCompetences) {
  const fileName = `evaluation_${evaluation.collaborateur.matricule}_${formatDate(evaluation.timestamps.creation).replace(/\s/g, '_')}.pdf`;
  construirePDF(evaluation, analyse).save(fileName);
}
