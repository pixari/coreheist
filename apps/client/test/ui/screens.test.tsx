// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import type { Choices } from '../../src/match/choices.ts';
import { problem } from '../../src/match/choices.ts';
import { Home } from '../../src/screens/home/Home.tsx';
import { Loadout } from '../../src/screens/loadout/Loadout.tsx';
import { Lobby } from '../../src/screens/lobby/Lobby.tsx';
import { useState } from 'preact/hooks';
import { EMPTY_FEEDBACK } from '../../src/match/notes.ts';
import { FeedbackScreen } from '../../src/screens/feedback/FeedbackScreen.tsx';
import { Result } from '../../src/screens/result/Result.tsx';

afterEach(cleanup);

const CHOICES: Choices = { map: 'alpha', night: false, squad: ['runner', 'runner', 'guard'], deck: ['sprint', 'sprint', 'scan', 'smoke', 'aim', 'shield', 'mine', 'hook'] };
const none = (): void => undefined;

function home(over: Partial<Parameters<typeof Home>[0]> = {}) {
  const props = { choices: CHOICES, mode: 'bot' as const, problem: null, onMode: vi.fn(), onEdit: vi.fn(), onSettings: vi.fn(), onPlay: vi.fn(), onTab: vi.fn(), onAbout: vi.fn(), onFeedback: vi.fn(), ...over };
  render(<Home {...props} />);
  return props;
}

describe('screens', () => {
  it('home: picks the opponent, opens the editors and plays', () => {
    const p = home();
    fireEvent.click(screen.getByRole('radio', { name: /Vs friend/ }));
    expect(p.onMode).toHaveBeenCalledWith('friend');
    fireEvent.click(screen.getByRole('button', { name: 'Edit deck' }));
    expect(p.onEdit).toHaveBeenCalledWith('deck');
    fireEvent.click(screen.getByRole('button', { name: /Map and light/ }));
    expect(p.onSettings).toHaveBeenCalled();
    fireEvent.click(document.getElementById('start')!);
    expect(p.onPlay).toHaveBeenCalled();
  });

  it('home: an unfinished deck blocks play and says why', () => {
    const c = { ...CHOICES, deck: CHOICES.deck.slice(0, 5) };
    const p = home({ choices: c, problem: problem(c) });
    const play = document.getElementById('start') as HTMLButtonElement;
    expect(play.disabled).toBe(true);
    expect(play.textContent).toMatch(/deck has 8 cards/);
    fireEvent.click(play);
    expect(p.onPlay).not.toHaveBeenCalled();
  });

  it('home: an invite hides the opponent choice and says Join', () => {
    home({ invited: true });
    expect(screen.queryByRole('radio', { name: /Vs bot/ })).toBeNull();
    expect(document.getElementById('start')!.textContent).toContain('Join');
  });

  it('loadout: a third Runner is refused, another class is placed', () => {
    const onChange = vi.fn();
    render(<Loadout tab="squad" choices={CHOICES} onTab={none} onChange={onChange} onRandom={none} onBack={none} onMainTab={none} />);
    const unit3 = screen.getByRole('group', { name: 'Unit 3' });
    const runner = [...unit3.querySelectorAll('button')].find((b) => b.textContent === 'Runner') as HTMLButtonElement;
    expect(runner.disabled).toBe(true);
    const scout = [...unit3.querySelectorAll('button')].find((b) => b.textContent === 'Scout') as HTMLButtonElement;
    fireEvent.click(scout);
    expect(onChange).toHaveBeenCalledWith({ ...CHOICES, squad: ['runner', 'runner', 'scout'] });
  });

  it('loadout: a card leaves the deck from the strip and joins it from the grid', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Loadout tab="deck" choices={CHOICES} onTab={none} onChange={onChange} onRandom={none} onBack={none} onMainTab={none} />);
    fireEvent.click(screen.getByRole('button', { name: 'Take Scan out' }));
    const seven = onChange.mock.calls[0]![0] as Choices;
    expect(seven.deck).toHaveLength(7);
    rerender(<Loadout tab="deck" choices={seven} onTab={none} onChange={onChange} onRandom={none} onBack={none} onMainTab={none} />);
    const gridCard = (id: string): HTMLButtonElement => document.querySelector(`button[data-card="${id}"]`) as HTMLButtonElement;
    const medkit = gridCard('medkit');
    fireEvent.click(medkit);
    expect((onChange.mock.calls[1]![0] as Choices).deck).toContain('medkit');
    expect(gridCard('sprint').disabled).toBe(true);
    expect(gridCard('scan').disabled).toBe(false);
  });

  it('lobby: shows the link to send and copies it', () => {
    const onCopy = vi.fn();
    render(<Lobby state={{ phase: 'waiting', link: 'https://coreheist.com/?match=abc', seats: 1, map: 'Alpha', night: false, you: 'Silent Fox 27', opponent: null, ready: { you: true, them: false } }} onCancel={none} onBot={() => undefined} onSearch={() => undefined} onCopy={onCopy} />);
    expect(screen.getByRole('group', { name: /Silent Fox 27 versus/ })).toBeTruthy();
    expect((document.querySelector('#lobby .link') as HTMLInputElement).value).toContain('?match=abc');
    fireEvent.click(screen.getByRole('button', { name: /Copy link/ }));
    expect(onCopy).toHaveBeenCalled();
  });

  it('result: passes the note and the choice to play again', () => {
    const onDone = vi.fn();
    render(<Result outcome="win" sentence="You win by capture." turn={11} limit={16} where="on this device" online={false} onDone={onDone} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Victory');
    fireEvent.click(screen.getByRole('radio', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: 'great moment' }));
    fireEvent.click(screen.getByRole('button', { name: /Rematch/ }));
    expect(onDone).toHaveBeenCalledWith(true, { fun: 4, tags: ['great moment'] });
  });

  it('home: says it is a beta and asks for feedback, but not from an invited player', () => {
    const p = home();
    fireEvent.click(screen.getByRole('button', { name: /^Beta/ }));
    expect(p.onAbout).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Give feedback/ }));
    expect(p.onFeedback).toHaveBeenCalled();
    cleanup();
    home({ invited: true });
    expect(screen.queryByRole('button', { name: /^Beta/ })).not.toBeNull();
    expect(screen.queryByRole('button', { name: /Give feedback/ })).toBeNull();
  });

  it('feedback: keeps the text when sending fails, and thanks when it works', async () => {
    const onSend = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const Form = () => {
      const [d, set] = useState(EMPTY_FEEDBACK);
      return <FeedbackScreen value={d} onChange={set} onSend={onSend} onBack={none} />;
    };
    render(<Form />);
    const send = (): HTMLButtonElement => document.getElementById('feedback-send') as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'A bug' }));
    expect(send().disabled).toBe(true);
    fireEvent.input(screen.getByRole('textbox'), { target: { value: 'The core vanished' } });
    fireEvent.click(send());
    expect((await screen.findByRole('alert')).textContent).toMatch(/not sent/);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('The core vanished');
    fireEvent.click(send());
    expect((await screen.findByRole('status')).textContent).toMatch(/Thank you/);
  });
});
