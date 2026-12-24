import { Chip } from '../../ui/index.ts';
import { TAGS } from '../../match/notes.ts';
import type { Tag } from '../../match/notes.ts';
import { Label } from '../frame/Frame.tsx';
import s from './NoteForm.module.css';

export interface NoteDraft {
  readonly fun?: number;
  readonly tags: readonly Tag[];
  readonly text?: string;
}

export const EMPTY_NOTE: NoteDraft = { tags: [] };

/** Fun 1–5, tags and a sentence: the parts of a note after a match or during one. */
export function NoteForm({ value, onChange, online = false }: {
  readonly value: NoteDraft; readonly onChange: (n: NoteDraft) => void;
  /** Against a person: the tags about the bot are left out. */
  readonly online?: boolean;
}) {
  const toggle = (t: Tag): void => onChange({ ...value, tags: value.tags.includes(t) ? value.tags.filter((x) => x !== t) : [...value.tags, t] });
  return (
    <div class={s.form}>
      <Label>How fun was it?</Label>
      <div class={s.fun} role="radiogroup" aria-label="Fun, 1 to 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value.fun === n}
            class={s.score}
            onClick={() => onChange(value.fun === n ? { tags: value.tags, ...(value.text ? { text: value.text } : {}) } : { ...value, fun: n })}
          >
            {n}
          </button>
        ))}
      </div>
      <Label>Anything stood out?</Label>
      <div class={s.tags}>
        {TAGS.filter((t) => !online || !t.startsWith('bot ')).map((t) => (
          <Chip key={t} on={value.tags.includes(t)} onClick={() => toggle(t)}>{t}</Chip>
        ))}
      </div>
      <textarea
        id="note-text"
        class={s.text}
        rows={2}
        placeholder="Anything else? (optional)"
        aria-label="Note"
        value={value.text ?? ''}
        onInput={(e) => onChange({ ...value, text: (e.currentTarget as HTMLTextAreaElement).value })}
      />
    </div>
  );
}
