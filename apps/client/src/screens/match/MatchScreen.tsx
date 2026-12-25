import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CLASS_IDS, CLASSES, RULES, SIGNAL_IDS } from '@coreheist/rules';
import type { ClassId, MatchView, OwnUnitView, SignalId } from '@coreheist/rules';
import { ActionBar, Button, Chip, Coach, CoreStatus, EndTurnButton, HandRow, Icon, IconButton, IntelStrip, Panel, Segmented, Sheet, TOKENS, TurnTrack, UnitDock } from '../../ui/index.ts';
import type { Action, CorePlace, IconName } from '../../ui/index.ts';
import { canAct, CLASS_NAMES, specialTargets } from '../../match/input.ts';
import type { InputState } from '../../match/input.ts';
import type { CoachLine, CoachTone } from '../../match/coach.ts';
import { CARD_NAMES, SIGNAL_TEXT } from '../../match/text.ts';
import { EMPTY_NOTE, NoteForm } from '../note/NoteForm.tsx';
import type { NoteDraft } from '../note/NoteForm.tsx';
import type { SoundSettings } from '../../platform/audio.ts';
import { SoundToggles } from '../sound/SoundToggles.tsx';
import { MatchIntro, TurnBanner } from './Overture.tsx';
import type { Players } from './Overture.tsx';
import s from './MatchScreen.module.css';

export type MatchSheet = 'none' | 'menu' | 'log' | 'note' | 'signals';

/** What the match screen shows: the view, the person's picks and the words around them. */
export interface HudState {
  readonly view: MatchView;
  readonly input: InputState;
  readonly coach: CoachLine;
  /** Every unit has done what it can this turn. */
  readonly allDone: boolean;
  /** What the opponent did that the person saw, until it is closed. */
  readonly summary: { readonly title: string; readonly lines: readonly string[] } | null;
  readonly log: readonly string[];
  /** Renderer and build, for the menu. */
  readonly info: string;
  /** Who plays, for the face-off and the top bar. */
  readonly players: Players;
  /** Show the face-off: the match has just started and the person has not seen it yet. */
  readonly intro: boolean;
  /** Online only: the quick signal on screen now, and whether the opponent's are muted. */
  readonly signals: SignalsState | null;
}

export interface SignalsState {
  readonly shown: { readonly mine: boolean; readonly from: string; readonly text: string; readonly key: number } | null;
  readonly muted: boolean;
}

/** The turn clock (online): seconds left on the person's turn, or a line about the opponent's. */
export interface MatchClock {
  readonly seconds: number | null;
  readonly note: string | null;
  /** The note is about a lost connection, the person's or the opponent's: it stands out. */
  readonly alert?: boolean;
}

export interface MatchActions {
  unit(id: string): void;
  card(index: number): void;
  /** pass, shove, mark, confirm, cancel, shove-now (shove the previewed target) */
  action(id: string): void;
  decoyLook(cls: ClassId): void;
  endTurn(): void;
  closeSummary(): void;
  rules(): void;
  leave(): void;
  /** Saves a note about this moment; resolves to whether it was saved. */
  saveNote(note: NoteDraft): Promise<boolean>;
  sound(s: SoundSettings): void;
  /** The face-off has gone. */
  introDone(): void;
  /** Online: send a quick signal, or mute the opponent's. */
  signal(id: SignalId): void;
  muteSignals(muted: boolean): void;
  /** Where the top bar ends and the dock starts, in pixels from the top: the board is framed between. */
  layout(top: number, dock: number): void;
}

export interface MatchScreenProps {
  readonly hud: HudState;
  readonly clock: MatchClock;
  readonly actions: MatchActions;
  /** Where notes are kept, in words. */
  readonly where: string;
  readonly sound: SoundSettings;
  /** For stories: a sheet already open. */
  readonly sheet?: MatchSheet;
  /** For stories: overlays hold still. */
  readonly still?: boolean;
}

/** Room for one coach line above the squad: the board ends there (the unit's buttons may cover it). */
const COACH_ROW = 44;

const COACH_ICON: Readonly<Record<CoachTone, IconName>> = { neutral: 'tap', ok: 'path', danger: 'attack', warn: 'core', target: 'tap' };

function place(c: MatchView['cores'][number]): CorePlace {
  return c.at === 'pedestal' ? 'pedestal' : c.at === 'ground' ? 'ground' : 'carried';
}

/** The word under a unit in the dock: what it is doing, or why it cannot. */
function unitState(v: MatchView, u: OwnUnitView): string | undefined {
  if (!u.pos) return u.returnsAt === -1 ? 'Out' : `Back T${u.returnsAt}`;
  if (u.carrying) return 'Core';
  if (u.shielded) return 'Shield';
  if (u.silent) return 'Silent';
  if (u.exposed) return 'Seen';
  const own = v.turn.own;
  if (!own || canAct(v, u)) return undefined;
  // On the starting side's first turn a unit that has not moved is not done: it waits for turn 2.
  return !own.activated.includes(u.id) && own.active !== u.id ? 'Next turn' : 'Done';
}

/** Whether the window is wide (a computer): the match is laid out across the screen. */
function useWide(): boolean {
  const query = `(min-width: ${TOKENS.wide.from}px) and (min-height: 560px)`;
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = (): void => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return wide;
}

/** The match on a phone: status on top, the board in the middle, everything you touch under the thumb. */
export function MatchScreen({ hud, clock, actions, where, sound, sheet: initial = 'none', still = false }: MatchScreenProps) {
  const { view: v, input } = hud;
  const [sheet, setSheet] = useState<MatchSheet>(initial);
  const [note, setNote] = useState<NoteDraft>(EMPTY_NOTE);
  const top = useRef<HTMLElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLElement>(null);
  const wide = useWide();
  useLayoutEffect(() => {
    const t = top.current?.getBoundingClientRect().bottom ?? 0;
    // A phone held sideways: the coach line floats over the board instead of taking a row.
    const low = window.matchMedia('(max-height: 520px) and (orientation: landscape)').matches;
    // Wide, the squad stands on the left of the bottom bar and sets its height; narrow, the board
    // ends one coach line above the squad.
    const d = wide
      ? (bottom.current?.getBoundingClientRect().top ?? window.innerHeight)
      : (dock.current?.getBoundingClientRect().top ?? window.innerHeight) - (low ? 0 : COACH_ROW);
    actions.layout(t, d);
  });
  // The latest events, without the turn headings of the log.
  const feed = wide ? hud.log.filter((l) => !l.startsWith('—')).slice(-5) : [];
  const own = v.turn.own;
  const theirs = v.side === 0 ? 1 : 0;
  const turn = v.turn.number[own ? v.side : theirs];
  const discarding = (own?.mustDiscard ?? 0) > 0;
  const cardIndex = input.card ? v.hand.indexOf(input.card) : -1;
  const close = (): void => setSheet('none');
  const save = (): void => {
    void actions.saveNote(note).then((ok) => {
      if (!ok) return;
      setNote(EMPTY_NOTE);
      close();
    });
  };
  return (
    <div class={`${s.screen} ${input.card ? s.targeting : ''} ${still ? s.still : ''}`} id="hud">
      <header class={s.top} id="top" ref={top}>
        <div class={s.track}>
          <TurnTrack turn={turn} limit={RULES.turnLimit} mine={!!own} {...(v.variant === 'B' ? { alarm: RULES.alarmRevealTurn } : {})} />
        </div>
        <CoreStatus own={place(v.cores[v.side])} enemy={place(v.cores[theirs])} wide={wide} />
        {hud.signals && (
          <IconButton id="signal-btn" icon={hud.signals.muted ? 'signalOff' : 'signal'} label="Quick signals" on={sheet === 'signals'} onClick={() => setSheet(sheet === 'signals' ? 'none' : 'signals')} />
        )}
        <IconButton id="menu-btn" icon="menu" label="Menu" on={sheet === 'menu'} onClick={() => setSheet(sheet === 'menu' ? 'none' : 'menu')} />
      </header>
      <div class={s.under}>
        {v.modifier === 'night' && <span class={s.tag}><Icon name="night" size={12} />Night: sight −1</span>}
        {clock.note && (
          <span class={`${s.tag} ${clock.alert ? s.alert : s.warn}`} id="clock" role="status">
            {clock.alert && <i class={s.pulse} aria-hidden="true" />}
            {clock.note}
          </span>
        )}
      </div>
      {hud.signals?.shown && (
        <div class={s.signalRow} aria-live="polite">
          <span class={`${s.bubble} ${hud.signals.shown.mine ? s.mine : s.theirs}`} key={hud.signals.shown.key} id="signal-shown">
            <b>{hud.signals.shown.from}</b> {hud.signals.shown.text}
          </span>
        </div>
      )}
      {hud.summary && (
        <div class={s.summary}>
          <IntelStrip title={hud.summary.title} lines={hud.summary.lines} onClose={actions.closeSummary} />
        </div>
      )}

      {wide && feed.length > 0 && (
        <ol class={s.feed} aria-label="Latest events">
          {feed.map((line, i) => <li key={`${hud.log.length}-${i}`}>{line}</li>)}
        </ol>
      )}

      <footer class={s.bottom} ref={bottom}>
        <div class={s.lead}>
        {input.card ? (
          <CardPrompt input={input} text={hud.coach.text} onCancel={() => actions.action('cancel')} onDecoyLook={actions.decoyLook} />
        ) : (
          <div class={s.coachRow}>
            <Coach tone={hud.coach.tone} icon={COACH_ICON[hud.coach.tone]}>
              {hud.coach.lead && <b>{hud.coach.lead}</b>}
              {hud.coach.text}
            </Coach>
          </div>
        )}
        <Actions view={v} input={input} onAction={actions.action} />
        </div>
        <EndTurnButton
          ready={hud.allDone && !v.result}
          disabled={!own || discarding || !!v.result}
          onClick={actions.endTurn}
          {...(clock.seconds !== null ? { seconds: clock.seconds } : {})}
        />
          <div class={s.squad} id="squad" ref={dock}>
            {v.units.map((u) => {
              const k = CLASSES[u.cls];
              const state = unitState(v, u);
              const steps = Math.floor(u.moveLeft / 2);
              return (
                <UnitDock
                  key={u.id}
                  cls={u.cls}
                  name={CLASS_NAMES[u.cls]}
                  hp={u.hp}
                  maxHp={k.hp}
                  steps={steps}
                  maxSteps={Math.max(k.move, steps)}
                  selected={input.selected === u.id}
                  done={!u.pos || (!!own && !canAct(v, u))}
                  carrying={u.carrying}
                  {...(state ? { state } : {})}
                  onClick={() => actions.unit(u.id)}
                />
              );
            })}
          </div>
        <HandRow
          cards={v.hand.map((c) => ({ card: c, name: CARD_NAMES[c] }))}
          selected={cardIndex >= 0 ? cardIndex : null}
          deck={v.deckSize}
          disabled={!own || (!discarding && own.cardPlayed)}
          onPick={actions.card}
        />
      </footer>

      <div class={s.sheets}>
      {sheet === 'menu' && (
        <Sheet title="Menu" onClose={close}>
          <nav class={s.menu} id="menu">
            <Button id="rules-btn" icon="rules" block onClick={() => { close(); actions.rules(); }}>Rules</Button>
            <Button id="note-btn" icon="note" block onClick={() => setSheet('note')}>Leave a note</Button>
            <Button id="log-btn" icon="scan" block onClick={() => setSheet('log')}>Log</Button>
            <SoundToggles value={sound} onChange={actions.sound} />
            <Button id="leave-btn" icon="leave" variant="danger" block onClick={() => { close(); actions.leave(); }}>Leave match</Button>
            <p class={s.info} id="menu-info">{hud.info}</p>
          </nav>
        </Sheet>
      )}
      {sheet === 'signals' && hud.signals && (
        <Sheet title="Quick signals" onClose={close}>
          <div class={s.signals} id="signals">
            {SIGNAL_IDS.map((id) => (
              <Button key={id} variant="secondary" onClick={() => { actions.signal(id); close(); }}>{SIGNAL_TEXT[id]}</Button>
            ))}
          </div>
          <Chip icon={hud.signals.muted ? 'signalOff' : 'signal'} on={!hud.signals.muted} onClick={() => actions.muteSignals(!hud.signals?.muted)}>
            {hud.signals.muted ? "Opponent's signals off" : "Opponent's signals on"}
          </Chip>
        </Sheet>
      )}
      {sheet === 'log' && (
        <Sheet title="Log" onClose={close}>
          <ol class={s.log} id="log">
            {hud.log.map((line, i) => <li key={i}>{line}</li>)}
          </ol>
        </Sheet>
      )}
      {sheet === 'note' && (
        <Sheet title="A note about this moment" onClose={close}>
          <div class={s.note} id="remark">
            <p class={s.info}>Saved with the match so far, {where}.</p>
            <NoteForm value={note} onChange={setNote} />
            <Button id="remark-save" variant="primary" icon="confirm" block onClick={save}>Save note</Button>
          </div>
        </Sheet>
      )}
      </div>
      {/* Held while the face-off is up; the first turn is announced as it goes. */}
      <TurnBanner turnKey={own && !v.result && !hud.intro ? `${v.turn.number[v.side]}` : null} text="Your turn" />
      {hud.intro && <MatchIntro players={hud.players} youFirst={!!own} onDone={actions.introDone} still={still} />}
    </div>
  );
}

/** The chosen card, its rule and how to cancel: in place of the coach line, while it waits for a target. */
function CardPrompt({ input, text, onCancel, onDecoyLook }: { readonly input: InputState; readonly text: string; readonly onCancel: () => void; readonly onDecoyLook: (cls: ClassId) => void }) {
  const card = input.card;
  if (!card) return null;
  return (
    <Panel tone="target" glow fillClass={s.prompt}>
      <div class={s.promptRow}>
        <div class={s.promptText}>
          <b>{CARD_NAMES[card]}</b>
          <span>{text}</span>
        </div>
        <IconButton icon="close" label="Cancel the card" onClick={onCancel} />
      </div>
      {card === 'decoy' && (
        <Segmented
          label="The decoy looks like"
          value={input.decoyLook}
          onChange={onDecoyLook}
          options={CLASS_IDS.map((c) => ({ value: c, label: CLASS_NAMES[c] }))}
        />
      )}
    </Panel>
  );
}

/** What the selected unit can do besides moving and attacking, and the confirm of a preview. */
function Actions({ view: v, input, onAction }: { readonly view: MatchView; readonly input: InputState; readonly onAction: (id: string) => void }) {
  const u = v.units.find((x) => x.id === input.selected);
  const actions: Action[] = [];
  if (input.preview) {
    const p = input.preview;
    actions.push({ id: 'confirm', label: p.kind === 'attack' ? 'Attack' : p.kind === 'leap' ? 'Leap' : 'Move', icon: p.kind === 'attack' ? 'fight' : 'path', danger: p.kind === 'attack' });
    // A Guardian next to the enemy it aims at may shove it instead: the choice is offered right there.
    if (p.kind === 'attack' && !p.via && u && specialTargets(v, u, 'shove').some((t) => t.x === p.at.x && t.y === p.at.y)) {
      actions.push({ id: 'shove-now', label: 'Shove', icon: 'guard', special: true });
    }
    actions.push({ id: 'cancel', label: 'Cancel', icon: 'close' });
  } else if (input.special || input.passing) {
    actions.push({ id: 'cancel', label: 'Cancel', icon: 'close' });
  } else if (u && v.turn.own && canAct(v, u)) {
    if (u.carrying) actions.push({ id: 'pass', label: 'Pass core', icon: 'core', special: true });
    if (specialTargets(v, u, 'shove').length) actions.push({ id: 'shove', label: 'Shove', icon: 'guard', special: true });
    if (specialTargets(v, u, 'mark').length) actions.push({ id: 'mark', label: 'Mark', icon: 'scout', special: true });
  }
  if (!actions.length) return null;
  return <ActionBar actions={actions} onAction={onAction} />;
}
