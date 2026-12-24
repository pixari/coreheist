import { useId, useState } from 'preact/hooks';
import { IconButton } from './IconButton.tsx';
import s from './Field.module.css';

export interface FieldProps {
  readonly label: string;
  readonly value: string;
  readonly onInput: (value: string) => void;
  /** `password` hides what is typed and adds a button to show it; `code` is for IDs, in wide capitals. */
  readonly kind?: 'text' | 'password' | 'code';
  /** What a password manager should fill in or save here. */
  readonly autoComplete?: string;
  readonly hint?: string;
  readonly placeholder?: string;
  readonly readOnly?: boolean;
  readonly id?: string;
}

/** The names password managers look for. */
const NAMES = { text: 'text', password: 'password', code: 'username' } as const;

/** A labelled line of text. The error of a form is shown by the form. */
export function Field({ label, value, onInput, kind = 'text', autoComplete = 'off', hint, placeholder, readOnly = false, id }: FieldProps) {
  const own = useId();
  const [seen, setSeen] = useState(false);
  const input = id ?? own;
  const hidden = kind === 'password' && !seen;
  return (
    <div class={s.field}>
      <label class={s.label} for={input}>{label}</label>
      <div class={s.line}>
        <input
          id={input}
          name={NAMES[kind]}
          class={`${s.input} ${kind === 'code' ? s.code : ''}`}
          {...(hidden ? { type: 'password' as const } : { type: 'text' as const })}
          autoComplete={autoComplete}
          autoCapitalize={kind === 'code' ? 'characters' : 'none'}
          autoCorrect="off"
          spellcheck={false}
          {...(placeholder ? { placeholder } : {})}
          readOnly={readOnly}
          {...(hint ? { 'aria-describedby': `${input}-hint` } : {})}
          value={value}
          onInput={(e) => onInput((e.currentTarget as HTMLInputElement).value)}
        />
        {kind === 'password' && <IconButton icon={seen ? 'hidden' : 'sight'} label={seen ? 'Hide password' : 'Show password'} onClick={() => setSeen(!seen)} />}
      </div>
      {hint && <p class={s.hint} id={`${input}-hint`}>{hint}</p>}
    </div>
  );
}
