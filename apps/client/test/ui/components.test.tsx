// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { Button, CardFace, EndTurnButton, HandRow, Pips, Segmented, TurnTrack } from '../../src/ui/index.ts';
import { breakable } from '../../src/ui/game/CardFace.tsx';

afterEach(cleanup);

describe('design-system components', () => {
  it('Button calls back on a tap and not when disabled', () => {
    const tap = vi.fn();
    const { rerender } = render(<Button onClick={tap}>Play</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(tap).toHaveBeenCalledTimes(1);
    rerender(<Button onClick={tap} disabled>Play</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(tap).toHaveBeenCalledTimes(1);
  });

  it('long card names break between syllables only', () => {
    const shown = (n: string): string => breakable(n).replace(/\u00AD/g, '-');
    expect(shown('Barricade')).toBe('Bar-ricade');
    expect(shown('Silence')).toBe('Silence');
    expect(shown('Quick return')).toBe('Quick return');
  });

  it('CardFace shows the kind from the catalog and reports selection', () => {
    render(<CardFace card="hook" name="Hook" variant="compact" selected onClick={() => undefined} />);
    const card = screen.getByRole('button');
    expect(card.textContent).toContain('pull');
    expect(card.textContent).toContain('Hook');
    expect(card.getAttribute('aria-pressed')).toBe('true');
  });

  it('CardFace without a handler is not a button', () => {
    render(<CardFace card="aim" name="Aim" />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('HandRow picks a card by its place in the hand', () => {
    const pick = vi.fn();
    render(<HandRow deck={5} onPick={pick} cards={[{ card: 'hook', name: 'Hook' }, { card: 'sprint', name: 'Sprint' }]} />);
    fireEvent.click(screen.getByText('Sprint'));
    expect(pick).toHaveBeenCalledWith(1);
    expect(screen.getByLabelText('5 cards left in the deck')).toBeTruthy();
  });

  it('Segmented is a radio group with one choice checked', () => {
    const change = vi.fn();
    render(<Segmented label="Loadout" value="squad" onChange={change} options={[{ value: 'squad', label: 'Squad' }, { value: 'deck', label: 'Deck' }]} />);
    expect(screen.getByRole('radio', { name: 'Squad' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Deck' }));
    expect(change).toHaveBeenCalledWith('deck');
  });

  it('Pips report their value to screen readers', () => {
    render(<Pips label="Health" value={2} max={3} />);
    const m = screen.getByRole('meter', { name: 'Health' });
    expect(m.getAttribute('aria-valuenow')).toBe('2');
    expect(m.querySelectorAll('i')).toHaveLength(3);
  });

  it('EndTurnButton shows the clock when there is one', () => {
    const { rerender } = render(<EndTurnButton ready={false} />);
    expect(screen.getByRole('button').textContent).toBe('Endturn');
    rerender(<EndTurnButton ready seconds={7} />);
    expect(screen.getByRole('button').textContent).toBe('7sEndturn');
  });

  it('TurnTrack draws one segment per turn', () => {
    const { container } = render(<TurnTrack turn={7} limit={16} alarm={9} mine />);
    expect(container.querySelectorAll('i')).toHaveLength(16);
    expect(screen.getByLabelText('Your turn 7 of 16')).toBeTruthy();
  });
});
