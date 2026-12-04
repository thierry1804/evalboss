import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from './ui/Card';
import { SURFACE } from './PageHeader';
import { supabase } from '../lib/supabase';
import { comparerEvaluations, Ligne } from '../lib/comparaison';
import { formatDate } from '../lib/utils';
import { GROUPE_LABELS, Reponse } from '../types';

interface Donnees {
  version: number | null;
  precedente?: { id: string; date: string; version: number | null; lignes: Ligne[]; posees: number };
}

const CHAMPS = 'id, matricule, reponses, created_at, questionnaire_id, questionnaire:questionnaires(numero)';

// Réponses du collaborateur complétées par la dernière évaluation manager
async function avecNotesManager(id: string, reponses: Reponse[]): Promise<Reponse[]> {
  const { data, error } = await supabase
    .from('evaluations_manager')
    .select('reponses_manager')
    .eq('evaluation_id', id)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  const notes = (data?.[0]?.reponses_manager ?? []) as Reponse[];
  return reponses.map((r) => ({
    ...r,
    noteManager: notes.find((n) => n.id === r.id || n.questionId === r.questionId || n.question === r.question)?.noteManager,
  }));
}

async function charger(id: string): Promise<Donnees> {
  const courante = await supabase.from('evaluations').select(CHAMPS).eq('id', id).single();
  if (courante.error) throw courante.error;
  const e = courante.data as any;
  const version = e.questionnaire?.numero ?? null;

  const anterieure = await supabase
    .from('evaluations')
    .select(CHAMPS)
    .eq('matricule', e.matricule)
    .neq('statut', 'brouillon')
    .lt('created_at', e.created_at)
    .order('created_at', { ascending: false })
    .limit(1);
  if (anterieure.error) throw anterieure.error;
  const a = anterieure.data?.[0] as any;
  if (!a) return { version };

  const [avant, apres] = await Promise.all([avecNotesManager(a.id, a.reponses), avecNotesManager(e.id, e.reponses)]);
  // Les questions des deux versions donnent la référence, par identifiant ou, pour les évaluations anciennes, par texte
  const versions = [a.questionnaire_id, e.questionnaire_id].filter(Boolean);
  const references = new Map<string, string>();
  if (versions.length) {
    const { data, error } = await supabase.from('questions').select('id, question, reference').in('questionnaire_id', versions);
    if (error) throw error;
    data.forEach((q) => {
      references.set(q.id, q.reference);
      references.set(q.question, q.reference);
    });
  }
  const cle = (r: Reponse) => references.get(r.questionId) ?? references.get(r.question) ?? r.question;

  return {
    version,
    precedente: {
      id: a.id,
      date: a.created_at,
      version: a.questionnaire?.numero ?? null,
      lignes: comparerEvaluations(avant, apres, cle),
      posees: apres.length,
    },
  };
}

const nomVersion = (v: number | null) => (v === null ? 'non versionné' : `version ${v}`);
const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(1)}%`);

function Ecart({ avant, apres }: { avant: number | null; apres: number | null }) {
  if (avant === null || apres === null) return <span className="text-gray-400">—</span>;
  const d = apres - avant;
  const ton = d > 0.05 ? 'text-green-700' : d < -0.05 ? 'text-red-700' : 'text-gray-500';
  return <span className={`font-semibold ${ton}`}>{d > 0.05 ? '+' : ''}{Math.abs(d) < 0.05 ? '0' : d.toFixed(1)} pts</span>;
}

export function Evolution({ evaluationId }: { evaluationId: string }) {
  const [d, setD] = useState<Donnees | null>(null);

  useEffect(() => {
    setD(null);
    charger(evaluationId).then(setD).catch((e) => console.error('Évolution indisponible:', e));
  }, [evaluationId]);

  if (!d) return null;
  const p = d.precedente;
  if (!p) return <p className="mb-4 text-right text-xs text-gray-500">Questionnaire {nomVersion(d.version)}</p>;
  const total = p.lignes[p.lignes.length - 1];

  return (
    <Card className={`mb-6 ${SURFACE}`}>
      <h3 className="text-lg font-semibold">Évolution</h3>
      <p className="mb-3 text-sm text-gray-500">
        Par rapport à l'évaluation du{' '}
        <Link to={`/admin/evaluations/${p.id}`} className="text-primary-700 underline">{formatDate(p.date)}</Link> (questionnaire{' '}
        {nomVersion(p.version)} ; actuel : {nomVersion(d.version)}). Comparaison limitée aux {total.communes} question(s) commune(s) sur {p.posees}.
      </p>
      {total.communes === 0 ? (
        <p className="text-sm text-gray-600">Aucune question commune : les deux évaluations ne sont pas comparables.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-gray-500">
              <tr>
                {['Rubrique', 'Auto avant', 'Auto maintenant', 'Écart', 'Manager avant', 'Manager maintenant', 'Écart'].map((t, i) => (
                  <th key={i} className="whitespace-nowrap px-2 py-2">{t}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {p.lignes.map((l) => (
                <tr key={l.groupe} className={l.groupe === 'total' ? 'font-semibold' : ''}>
                  <td className="whitespace-nowrap px-2 py-2">
                    {l.groupe === 'total' ? 'Toutes les questions communes' : GROUPE_LABELS[l.groupe]}{' '}
                    <span className="text-xs font-normal text-gray-400">({l.communes})</span>
                  </td>
                  <td className="px-2 py-2">{pct(l.autoAvant)}</td>
                  <td className="px-2 py-2">{pct(l.autoApres)}</td>
                  <td className="whitespace-nowrap px-2 py-2"><Ecart avant={l.autoAvant} apres={l.autoApres} /></td>
                  <td className="px-2 py-2">{pct(l.managerAvant)}</td>
                  <td className="px-2 py-2">{pct(l.managerApres)}</td>
                  <td className="whitespace-nowrap px-2 py-2"><Ecart avant={l.managerAvant} apres={l.managerApres} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
