import s from './EndTurnButton.module.css';

export interface EndTurnButtonProps {
  /** Every unit has done what it can: the button lights up. */
  readonly ready: boolean;
  /** Seconds left on the turn clock (online); none against the bot. */
  readonly seconds?: number;
  readonly disabled?: boolean;
  readonly onClick?: () => void;
}

/** Ends the turn. Holds the turn clock; turns red in the last 10 seconds. */
export function EndTurnButton({ ready, seconds, disabled = false, onClick }: EndTurnButtonProps) {
  const low = seconds !== undefined && seconds <= 10;
  const cls = [s.button, ready ? s.ready : '', low ? s.low : ''].filter(Boolean).join(' ');
  return (
    <button type="button" id="end-turn" class={cls} disabled={disabled} onClick={onClick}>
      <i class={s.hex} />
      <i class={s.inner} />
      <span class={s.label}>
        {seconds !== undefined && <span class={s.clock}>{seconds}s</span>}
        End
        <br />
        turn
      </span>
    </button>
  );
}
