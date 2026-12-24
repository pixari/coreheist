import type { ClassId } from '@coreheist/rules';
import { Panel } from '../components/Panel.tsx';
import { Bar, Pips } from '../components/Meter.tsx';
import { UnitBadge } from './UnitBadge.tsx';
import s from './UnitCard.module.css';

export interface UnitStats {
  readonly hp: number;
  readonly move: number;
  readonly sight: number;
}

/** The highest value of each stat among the classes, for bar lengths. */
export interface StatScale {
  readonly hp: number;
  readonly move: number;
  readonly sight: number;
}

export interface UnitProfileProps {
  readonly cls: ClassId;
  readonly name: string;
  readonly stats: UnitStats;
  readonly scale: StatScale;
  readonly selected?: boolean;
  readonly onClick?: () => void;
}

/** A class as a tall card: the squad on the home and squad screens. */
export function UnitProfile({ cls, name, stats, scale, selected = false, onClick }: UnitProfileProps) {
  const card = (
    <Panel tone={selected ? 'own' : 'neutral'} glow={selected} fillClass={s.profile}>
      <UnitBadge cls={cls} size={58} />
      <span class={s.name}>{name}</span>
      <span class={s.bars}>
        <Bar label="HP" value={stats.hp / scale.hp} />
        <Bar label="MV" value={stats.move / scale.move} />
        <Bar label="SI" value={stats.sight / scale.sight} />
      </span>
    </Panel>
  );
  return onClick ? <button type="button" class={s.button} aria-pressed={selected} onClick={onClick}>{card}</button> : card;
}

export interface UnitDockProps {
  readonly cls: ClassId;
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  /** Steps left this turn and the most it can have. */
  readonly steps: number;
  readonly maxSteps: number;
  readonly selected?: boolean;
  /** It has nothing left to do this turn. */
  readonly done?: boolean;
  readonly carrying?: boolean;
  /** A short state such as "down 1 turn". */
  readonly state?: string;
  readonly onClick?: () => void;
}

/** A unit in the match's thumb zone: class, health and steps left. Tapping it selects it. */
export function UnitDock({ cls, name, hp, maxHp, steps, maxSteps, selected = false, done = false, carrying = false, state, onClick }: UnitDockProps) {
  return (
    <button type="button" class={`${s.button} ${s.dockButton} ${done ? s.done : ''}`} aria-pressed={selected} onClick={onClick} data-unit={cls}>
      <Panel tone={selected ? 'own' : 'neutral'} glow={selected} fillClass={s.dock}>
        <UnitBadge cls={cls} size={32} carrying={carrying} />
        <span class={s.stats}>
          <span class={s.name}>{name}</span>
          <Pips label="Health" value={hp} max={maxHp} width={9} />
          {state ? <span class={s.state}>{state}</span> : <Pips label="Steps left" value={steps} max={maxSteps} width={5} height={5} />}
        </span>
      </Panel>
    </button>
  );
}
