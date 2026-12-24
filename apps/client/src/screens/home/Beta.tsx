import { Icon } from '../../ui/index.ts';
import s from './Beta.module.css';

/** Beside the logo: the game is a beta. Opens the page that says what that means. */
export function BetaBadge({ onClick }: { readonly onClick: () => void }) {
  return (
    <button type="button" id="about-btn" class={s.badge} onClick={onClick} aria-label="Beta: about the game and what is coming">
      <span class={s.tag}>Beta</span>
    </button>
  );
}

/** Shares the tagline's line, so asking for feedback takes no room from the match choices on a phone. */
export function FeedbackButton({ onClick }: { readonly onClick: () => void }) {
  return (
    <button type="button" id="feedback-btn" class={s.feedback} onClick={onClick}>
      <Icon name="note" size={16} />
      Give feedback
    </button>
  );
}
