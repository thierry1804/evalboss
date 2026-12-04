export interface Modele {
  nom: string;
  performance: string | null;
  usage: string | null;
  gratuit: boolean | null;
  prixEntree: number | null;
  prixSortie: number | null;
  coutAnalyse: number | null;
}

export interface ListeModeles {
  modeles: Modele[];
  enDirect: boolean;
  releveLe: string;
  analyseType: { entree: number; sortie: number; mesuree: boolean };
}

export const dollars = (v: number, decimales = 4) =>
  `${v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: decimales })} $`;

export const libelleModele = (m: Modele) =>
  m.coutAnalyse === null
    ? `${m.nom} · tarif non publié`
    : `${m.nom} · ${m.performance} · ≈ ${dollars(m.coutAnalyse)} par analyse`;

interface Props {
  liste: ListeModeles;
  choisi: string;
  onChoisir: (nom: string) => void;
}

export function FicheModele({ liste, choisi, onChoisir }: Props) {
  const m = liste.modeles.find((x) => x.nom === choisi);
  const prix = (v: number | null) => (v === null ? '—' : dollars(v));

  return (
    <div className="!mt-2 space-y-2 text-sm text-gray-600">
      {m && (
        <p className="rounded-lg bg-gray-50 p-3">
          <strong className="text-gray-900">Performance : {m.performance ?? 'non renseignée'}.</strong> {m.usage}
          <span className="block">
            {m.prixEntree === null
              ? 'Tarif non publié par Google.'
              : `${prix(m.prixEntree)} en entrée, ${prix(m.prixSortie)} en sortie par million de jetons${m.gratuit ? ' · offre gratuite disponible' : ''}.`}
          </span>
        </p>
      )}
      <details>
        <summary className="cursor-pointer font-medium text-primary-700">Comparer les modèles</summary>
        <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 uppercase text-gray-500">
              <tr>
                {['Modèle', 'Performance', 'Entrée / M', 'Sortie / M', 'Par analyse'].map((t) => (
                  <th key={t} className="whitespace-nowrap px-3 py-2">{t}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {liste.modeles.map((x) => (
                <tr key={x.nom} className={x.nom === choisi ? 'bg-primary-50' : ''}>
                  <td className="px-3 py-2">
                    <button type="button" aria-pressed={x.nom === choisi} onClick={() => onChoisir(x.nom)} className="whitespace-nowrap font-medium text-primary-700 hover:underline">
                      {x.nom}
                    </button>
                    {x.usage && <span className="block text-gray-500">{x.usage}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">{x.performance ?? '—'}</td>
                  <td className="whitespace-nowrap px-3 py-2">{prix(x.prixEntree)}</td>
                  <td className="whitespace-nowrap px-3 py-2">{prix(x.prixSortie)}</td>
                  <td className="whitespace-nowrap px-3 py-2">{prix(x.coutAnalyse)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="text-xs text-gray-500">
        {liste.enDirect ? 'Liste fournie par Google pour votre clé.' : 'Liste indicative : enregistrez une clé valide.'}{' '}
        Tarifs relevés le {new Date(liste.releveLe).toLocaleDateString('fr-FR')} (offre payante). Coût par analyse estimé pour{' '}
        {liste.analyseType.entree} jetons envoyés et {liste.analyseType.sortie} reçus
        {liste.analyseType.mesuree ? ' (moyenne mesurée)' : ' (hypothèse)'}. La performance est un classement indicatif.
      </p>
    </div>
  );
}
