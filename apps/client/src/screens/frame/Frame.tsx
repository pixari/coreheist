import type { ComponentChildren } from 'preact';
import { IconButton, TabBar } from '../../ui/index.ts';
import type { Tab } from '../../ui/index.ts';
import s from './Frame.module.css';

export type MainTab = 'play' | 'squad' | 'rules' | 'account';

export const MAIN_TABS: readonly Tab<MainTab>[] = [
  { value: 'play', label: 'Play', icon: 'play' },
  { value: 'squad', label: 'Squad', icon: 'loadout' },
  { value: 'rules', label: 'Rules', icon: 'rules' },
  { value: 'account', label: 'Account', icon: 'profile' },
];

export interface FrameProps {
  /** The element id, for tests and links. */
  readonly id: string;
  /** The screen's title; the home screen draws its own header instead. */
  readonly title?: string;
  /** Shows a back button that calls it. */
  readonly onBack?: () => void;
  /** Small things at the right of the header (a count, an icon button). */
  readonly aside?: ComponentChildren;
  /** Fixed under the header, above the scrolling body (tabs of the screen, a deck strip). */
  readonly top?: ComponentChildren;
  /** Fixed buttons at the bottom, in the thumb zone. */
  readonly footer?: ComponentChildren;
  /** The app's main tabs, on the top-level screens. */
  readonly tab?: MainTab;
  readonly onTab?: (tab: MainTab) => void;
  /** Over the board beside the panel, on a wide screen only (the map's name on the home screen). */
  readonly stage?: ComponentChildren;
  /** Lets the board show through more (screens over a running match). */
  readonly over?: boolean;
  readonly children: ComponentChildren;
}

/**
 * The layout of every screen outside the match: a header, a body that scrolls, the buttons in the
 * thumb zone and, on top-level screens, the tab bar. On a wide screen it becomes a panel on the left,
 * with the board beside it.
 */
export function Frame({ id, title, onBack, aside, top, footer, tab, onTab, stage, over = false, children }: FrameProps) {
  return (
    <div id={id} class={`${s.frame} ${over ? s.over : ''}`}>
      <div class={s.column}>
        {(title || onBack || aside) && (
          <header class={s.header}>
            {onBack && <IconButton icon="back" label="Back" onClick={onBack} />}
            {title && <h1 class={s.title}>{title}</h1>}
            <span class={s.aside}>{aside}</span>
          </header>
        )}
        {top && <div class={s.top}>{top}</div>}
        {/* Focusable, so the body scrolls with the keyboard when it holds no buttons (the rules). */}
        <main class={s.body} tabIndex={0}>{children}</main>
        {footer && <footer class={s.footer}>{footer}</footer>}
        {tab && onTab && <TabBar tabs={MAIN_TABS} value={tab} onChange={onTab} />}
      </div>
      {stage && <div class={s.stage}>{stage}</div>}
    </div>
  );
}

/** A small uppercase heading inside a screen. */
export function Label({ children, aside }: { readonly children: ComponentChildren; readonly aside?: ComponentChildren }) {
  return (
    <div class={s.label}>
      <h2>{children}</h2>
      {aside}
    </div>
  );
}

/** A text link styled for the header and labels ("Edit"). */
export function LinkButton({ children, onClick, label }: { readonly children: ComponentChildren; readonly onClick: () => void; readonly label?: string }) {
  return <button type="button" class={s.link} onClick={onClick} aria-label={label}>{children}</button>;
}
