import { copyFileSync, mkdtempSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatLoginId, newLoginId, parseLoginId } from '../src/accounts/ids.ts';
import { BusyError, PasswordHasher, passwordProblem } from '../src/accounts/passwords.ts';
import { AccountStore } from '../src/accounts/store.ts';
import { limitKey, RateLimiter } from '../src/limits.ts';

const cheap = { N: 2, r: 1, p: 1 };

describe('account IDs', () => {
  it('are 12 characters without look-alikes, and differ', () => {
    const ids = Array.from({ length: 2000 }, newLoginId);
    expect(new Set(ids).size).toBe(2000);
    for (const id of ids) expect(id).toMatch(/^[0-9A-HJKMNP-TV-Z]{12}$/);
  });
  it('are read back however a person types them', () => {
    expect(formatLoginId('7K4MQ2XP9T10')).toBe('7K4M-Q2XP-9T10');
    for (const typed of ['7K4M-Q2XP-9T10', '7k4mq2xp9t10', ' 7k4m q2xp 9tlo ', '7K4M-Q2XP-9TIO']) expect(parseLoginId(typed)).toBe('7K4MQ2XP9T10');
  });
  it('are refused when they cannot be one', () => {
    for (const bad of ['', '7K4M', '7K4M-Q2XP-9T1U', '7K4M-Q2XP-9T100', 12, null, 'x'.repeat(1000)]) expect(parseLoginId(bad)).toBeNull();
  });
});

describe('passwords', () => {
  it('need length and nothing else', () => {
    expect(passwordProblem('elevenchars')).toBe('password_short');
    expect(passwordProblem('correct horse battery')).toBeNull();
    expect(passwordProblem('una volpe nella nebbia')).toBeNull();
    expect(passwordProblem('x7'.repeat(64) + 'z')).toBe('password_long');
    // Characters are counted as people count them, not as bytes.
    expect(passwordProblem('🦊🐺🦅🐍')).toBe('password_short');
  });
  it('are refused when common or a pattern', () => {
    for (const p of ['1qaz2wsx3edc', 'QWERTY123456', 'password1234', '123password!!!', 'CoreHeist2026', 'aaaaaaaaaaaa', 'abcabcabcabc', 'abcdefghijkl', '123456789012', '210987654321']) {
      expect(passwordProblem(p), p).toBe('password_common');
    }
  });
  it('match only themselves, in any Unicode form', async () => {
    const h = new PasswordHasher({ cost: cheap });
    const stored = await h.hash('perché-la-volpe');
    expect(stored).not.toContain('volpe');
    expect(await h.hash('perché-la-volpe')).not.toBe(stored);
    expect(await h.matches('perche\u0301-la-volpe', stored)).toBe(true);
    expect(await h.matches('perche-la-volpe', stored)).toBe(false);
    expect(await h.matches('perché-la-volpe', h.impossible())).toBe(false);
  });
  it('carry their cost, so it can be raised', async () => {
    const old = await new PasswordHasher({ cost: cheap }).hash('perché-la-volpe');
    const now = new PasswordHasher();
    expect(now.outdated(old)).toBe(true);
    expect(await now.matches('perché-la-volpe', old)).toBe(true);
    const fresh = await now.hash('perché-la-volpe');
    expect(fresh).toMatch(/^scrypt\$32768\$8\$3\$/);
    expect(now.outdated(fresh)).toBe(false);
  });
  it('are hashed a few at a time; past the queue the answer is busy', async () => {
    const h = new PasswordHasher({ running: 1, waiting: 2, cost: cheap });
    const all = await Promise.allSettled(Array.from({ length: 5 }, () => h.hash('perché-la-volpe')));
    expect(all.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled', 'rejected', 'rejected']);
    expect((all[4] as PromiseRejectedResult).reason).toBeInstanceOf(BusyError);
    await expect(h.hash('perché-la-volpe')).resolves.toBeTruthy();
  });
});

describe('account store', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const start = Date.UTC(2027, 0, 1, 12);
  const someone = { loginId: 'AAAABBBBCCCC', passwordHash: 'h', name: 'Silent Fox 27', createdAt: start };

  it('keeps accounts across restarts, one per ID', () => {
    const dir = mkdtempSync(join(tmpdir(), 'accounts-'));
    const a = new AccountStore(dir);
    expect(a.create(someone)).not.toBeNull();
    expect(a.create(someone)).toBeNull();
    a.close();
    const b = new AccountStore(dir);
    expect(b.byLoginId('AAAABBBBCCCC')?.name).toBe('Silent Fox 27');
    b.close();
  });

  it('opens a session only for the password that was checked', () => {
    const s = new AccountStore(mkdtempSync(join(tmpdir(), 'accounts-')));
    const a = s.create(someone)!;
    const [t1, t2] = [Buffer.from('1'), Buffer.from('2')];
    expect(s.openSession(t1, a, start)).toBe(true);
    expect(s.changePassword(a.key, 'h', 'h2', t1)).toBe(true);
    expect(s.openSession(t2, a, start)).toBe(false);
    expect(s.changePassword(a.key, 'h', 'h3', t1)).toBe(false);
    s.close();
  });

  it('keeps seven daily copies, any of which can take its place', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'accounts-'));
    const backups = join(dir, 'backups');
    const s = new AccountStore(dir);
    s.create(someone);
    const stale = join(backups, 'before-v2.db');
    writeFileSync(stale, '');
    utimesSync(stale, start / 1000, start / 1000);
    for (let d = 0; d < 9; d++) {
      await s.backup(start + d * DAY);
      await s.backup(start + d * DAY + 1000);
    }
    s.close();
    const files = readdirSync(backups).sort();
    expect(files).toEqual(['03', '04', '05', '06', '07', '08', '09'].map((d) => `accounts-2027-01-${d}.db`));

    const other = mkdtempSync(join(tmpdir(), 'accounts-'));
    copyFileSync(join(backups, files[6]!), join(other, 'accounts.db'));
    const restored = new AccountStore(other);
    expect(restored.byLoginId('AAAABBBBCCCC')).toMatchObject(someone);
    restored.close();
  });
});

describe('limits by address', () => {
  it('counts an IPv6 network as one', () => {
    expect(limitKey('2001:db8:1:2:aaaa::1')).toBe(limitKey('2001:0db8:1:2:bbbb:cccc:dddd:2'));
    expect(limitKey('2001:db8::1')).toBe('2001:db8:0:0');
    expect(limitKey('2001:db8:1:2::1')).not.toBe(limitKey('2001:db8:1:3::1'));
    expect(limitKey('::ffff:1.2.3.4')).toBe('1.2.3.4');
    expect(limitKey('1.2.3.4')).toBe('1.2.3.4');
  });
  it('gives back a request and says how long to wait', () => {
    let t = 0;
    const l = new RateLimiter(1, 1 / 30, () => t);
    l.take('a');
    expect(l.secondsLeft('a')).toBe(30);
    t = 10_000;
    expect(l.secondsLeft('a')).toBe(20);
    l.giveBack('a');
    expect(l.take('a')).toBe(true);
  });
});
