import { Button, Icon, Panel } from '../../ui/index.ts';
import type { IconName } from '../../ui/index.ts';
import { Frame, Label } from '../frame/Frame.tsx';
import s from './About.module.css';

export interface AboutProps {
  readonly build: string;
  readonly onBack: () => void;
  readonly onFeedback: () => void;
}

const STEPS: readonly { readonly icon: IconName; readonly title: string; readonly text: string }[] = [
  { icon: 'squad', title: 'Lead three units', text: 'Pick a squad and eight cards. You see only what your units see.' },
  { icon: 'core', title: 'Steal the core', text: 'Sneak, ambush or fight your way to the orange gem on their side.' },
  { icon: 'path', title: 'Bring it home', text: 'Carry it to your base before they catch you. A match has 16 turns.' },
];

const NOW = ['Matches against the bot, with no clock', 'Matches against a friend, by link', 'New maps made by the game, by day and by night', 'An account, if you want one, with the history of your matches'];
const NEXT = ['A rating, then opponents found for you'];
const KEPT = [
  'You can play without an account. We never ask for an email.',
  'An account holds its ID, your call sign, a scrambled form of your password, the public half of your passkeys and your finished matches. One cookie keeps you signed in, and nothing else uses cookies.',
  'Your squad and deck are remembered in this browser.',
  'We record the moves of each match, to balance the game.',
  'We count page visits with our own cookieless analytics.',
  'Feedback is kept with the game version, your screen size and your browser type.',
];

/** What the game is, what "beta" means here, and what the site keeps. */
export function About({ build, onBack, onFeedback }: AboutProps) {
  return (
    <Frame id="about" title="About the beta" onBack={onBack} footer={<Button id="about-feedback" variant="primary" icon="note" block onClick={onFeedback}>Give feedback</Button>}>
      <p class={s.lead}>CoreHeist is a free game of tactics and stealth for two players, in your browser.</p>
      <ol class={s.steps}>
        {STEPS.map((step) => (
          <li key={step.title}>
            <Panel fillClass={s.step}>
              <span class={s.icon}><Icon name={step.icon} size={22} /></span>
              <span class={s.stepText}><b>{step.title}</b>{step.text}</span>
            </Panel>
          </li>
        ))}
      </ol>

      <section class={s.section}>
        <Label>What beta means</Label>
        <p class={s.text}>You can play full matches today, but the game is not finished. Rules, cards and maps can change from one day to the next, and you may meet a bug. What you tell us decides what we fix first.</p>
      </section>
      <List title="Ready to play" icon="confirm" tone={s.ok} lines={NOW} />
      <List title="Coming next" icon="wait" tone={s.warn} lines={NEXT} />
      <List title="What we keep" icon="defend" tone={s.own} lines={KEPT} />
      <p class={s.build}>Version {build}</p>
    </Frame>
  );
}

function List({ title, icon, tone, lines }: { readonly title: string; readonly icon: IconName; readonly tone: string | undefined; readonly lines: readonly string[] }) {
  return (
    <section class={s.section}>
      <Label>{title}</Label>
      <ul class={s.list}>
        {lines.map((l) => <li key={l}><span class={tone}><Icon name={icon} size={16} /></span>{l}</li>)}
      </ul>
    </section>
  );
}
