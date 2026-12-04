import { calculateProgress } from '../lib/scoreCalculator';
import { Reponse } from '../types';

interface ProgressBarProps {
  reponses: Reponse[];
}

export function ProgressBar({ reponses }: ProgressBarProps) {
  const progress = calculateProgress(reponses);
  const answeredCount = reponses.filter(
    (r) => r.noteCollaborateur >= 1 && r.noteCollaborateur <= 5
  ).length;
  const totalCount = reponses.length;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-medium text-gray-700">
          {answeredCount}/{totalCount} questions notées
        </span>
        <span className="font-bold text-primary-700">{progress}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Progression"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full overflow-hidden rounded-full bg-gray-200"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary-600 to-ia-purple transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
