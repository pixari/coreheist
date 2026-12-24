import { useState } from 'preact/hooks';
import { Button, Icon } from '../../ui/index.ts';
import type { IconName } from '../../ui/index.ts';
import { canSend, FEEDBACK_KINDS, FEEDBACK_MAX } from '../../match/notes.ts';
import type { FeedbackDraft, FeedbackKind } from '../../match/notes.ts';
import { Frame, Label } from '../frame/Frame.tsx';
import s from './FeedbackScreen.module.css';

export type SendState = 'writing' | 'sending' | 'failed' | 'sent';

export interface FeedbackProps {
  readonly value: FeedbackDraft;
  readonly onChange: (d: FeedbackDraft) => void;
  /** Sends the draft; false when it did not arrive. */
  readonly onSend: () => Promise<boolean>;
  readonly onBack: () => void;
  /** Where the form starts, for the gallery. */
  readonly state?: SendState;
}

const MOODS: readonly { readonly icon: IconName; readonly label: string }[] = [
  { icon: 'mood1', label: 'Awful' },
  { icon: 'mood2', label: 'Poor' },
  { icon: 'mood3', label: 'Okay' },
  { icon: 'mood4', label: 'Good' },
  { icon: 'mood5', label: 'Great' },
];

const KINDS: Readonly<Record<FeedbackKind, { readonly icon: IconName; readonly label: string; readonly ask: string }>> = {
  bug: { icon: 'bug', label: 'A bug', ask: 'What happened, and what were you doing just before?' },
  idea: { icon: 'idea', label: 'An idea', ask: 'What would make the game better?' },
  confusing: { icon: 'confusing', label: 'Confusing', ask: 'What was hard to understand?' },
  praise: { icon: 'praise', label: 'I love it', ask: 'What did you enjoy most?' },
};

/** Feedback on the game, outside a match: a mood, what it is about and a message. */
export function FeedbackScreen({ value, onChange, onSend, onBack, state: initial = 'writing' }: FeedbackProps) {
  const [state, setState] = useState<SendState>(initial);
  const send = async (): Promise<void> => {
    setState('sending');
    setState((await onSend()) ? 'sent' : 'failed');
  };

  if (state === 'sent') {
    return (
      <Frame
        id="feedback"
        title="Feedback"
        onBack={onBack}
        footer={
          <>
            <Button onClick={() => setState('writing')}>Add more</Button>
            <Button variant="primary" icon="confirm" onClick={onBack}>Done</Button>
          </>
        }
      >
        <div class={s.thanks} role="status">
          <span class={s.gem} aria-hidden="true"><Icon name="core" size={44} /></span>
          <h2 class={s.heading}>Core secured. Thank you!</h2>
          <p class={s.text}>Your feedback reached us. We read every message, and it decides what we fix first.</p>
        </div>
      </Frame>
    );
  }

  const busy = state === 'sending';
  return (
    <Frame
      id="feedback"
      title="Feedback"
      onBack={onBack}
      footer={
        <Button id="feedback-send" variant="primary" icon="send" block disabled={busy || !canSend(value)} onClick={() => void send()}>
          {busy ? 'Sending…' : state === 'failed' ? 'Try again' : 'Send'}
        </Button>
      }
    >
      <p class={s.text}>CoreHeist is in beta and you can shape it. A face is enough, a few words are gold.</p>

      <section class={s.section}>
        <Label>How do you like it so far?</Label>
        <div class={s.moods} role="radiogroup" aria-label="How do you like it so far?">
          {MOODS.map((m, i) => (
            <label key={m.icon} class={`${s.option} ${s.mood}`} data-mood={i + 1}>
              <input type="radio" name="mood" checked={value.mood === i + 1} disabled={busy} onChange={() => onChange({ ...value, mood: i + 1 })} />
              <Icon name={m.icon} size={30} />
              {m.label}
            </label>
          ))}
        </div>
      </section>

      <section class={s.section}>
        <Label>What is it about?</Label>
        <div class={s.kinds} role="radiogroup" aria-label="What is it about?">
          {FEEDBACK_KINDS.map((k) => (
            <label key={k} class={`${s.option} ${s.kind}`}>
              <input type="radio" name="about" checked={value.about === k} disabled={busy} onChange={() => onChange({ ...value, about: k })} />
              <Icon name={KINDS[k].icon} size={18} />
              {KINDS[k].label}
            </label>
          ))}
        </div>
      </section>

      <section class={s.section}>
        <Label>Your message</Label>
        <textarea
          id="feedback-text"
          class={s.message}
          rows={5}
          maxLength={FEEDBACK_MAX}
          readOnly={busy}
          aria-label="Your message"
          placeholder={value.about ? KINDS[value.about].ask : 'Tell us anything, in any language.'}
          value={value.text}
          onInput={(e) => onChange({ ...value, text: (e.currentTarget as HTMLTextAreaElement).value })}
        />
        {state === 'failed' && <p class={s.failed} role="alert">It was not sent: the game server did not take it. Your text is still here, try again in a moment.</p>}
        <p class={s.small}>Sent with the game version, your screen size and your browser type. We don't ask who you are, so we can't reply: please leave out personal details.</p>
      </section>
    </Frame>
  );
}
