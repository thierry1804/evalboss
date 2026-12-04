import { Reponse } from '../types';
import { Card } from './ui/Card';
import { SURFACE } from './PageHeader';
import { Badge } from './ui/Badge';
import { Tooltip } from './ui/Tooltip';
import { Textarea } from './ui/Textarea';
import { NOTE_LABELS } from '../types';
import { Sparkles } from 'lucide-react';

interface QuestionCardProps {
  reponse: Reponse;
  onNoteChange: (note: number) => void;
  onCommentaireChange: (commentaire: string) => void;
  disabled?: boolean;
}

export function QuestionCard({ reponse, onNoteChange, onCommentaireChange, disabled = false }: QuestionCardProps) {
  const notes = [1, 2, 3, 4, 5];

  return (
    <Card className={`${SURFACE} ${reponse.noteCollaborateur ? 'border-l-4 border-l-primary-500' : ''}`}>
      <div className="flex items-start justify-between mb-4">
        <h3 className="flex-1 pr-2 text-base font-semibold text-gray-900 sm:text-lg">
          {reponse.question}
        </h3>
        {reponse.categorieIA && (
          <Badge variant="ia" className="flex items-center gap-1">
            <Sparkles size={14} />
            IA
          </Badge>
        )}
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Note (1 = Insuffisant, 5 = Excellent)
          </label>
          <div className="flex flex-wrap gap-2">
            {notes.map((note) => (
              <Tooltip key={note} content={NOTE_LABELS[note]} position="top">
                <button
                  type="button"
                  aria-pressed={reponse.noteCollaborateur === note}
                  aria-label={`Note ${note} : ${NOTE_LABELS[note]}`}
                  onClick={() => !disabled && onNoteChange(note)}
                  disabled={disabled}
                  className={`
                    h-11 w-11 rounded-xl font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 sm:h-12 sm:w-12
                    ${
                      reponse.noteCollaborateur === note
                        ? 'bg-primary-600 text-white shadow-lg shadow-primary-600/30'
                        : 'border border-gray-200 bg-white text-gray-700 hover:border-primary-400 hover:bg-primary-50'
                    }
                    ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
                  `}
                >
                  {note}
                </button>
              </Tooltip>
            ))}
          </div>
          {reponse.noteCollaborateur >= 1 && (
            <p className="mt-2 text-sm font-medium text-primary-700">{NOTE_LABELS[reponse.noteCollaborateur]}</p>
          )}
        </div>

        <Textarea
          label="Commentaire (optionnel)"
          value={reponse.commentaireCollaborateur || ''}
          onChange={(e) => !disabled && onCommentaireChange(e.target.value)}
          disabled={disabled}
          maxLength={500}
          showCharCount
          placeholder="Ajoutez un commentaire pour expliquer votre note..."
          rows={3}
        />
      </div>
    </Card>
  );
}

