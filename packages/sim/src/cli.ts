import { parseArgs } from 'node:util';
import type { CardId, Modifier, Variant } from '@coreheist/rules';
import { roleBot, strongBot } from './bot.ts';
import type { BotOptions } from './bot.ts';
import { metrics, report } from './metrics.ts';
import { run } from './runner.ts';
import type { BotFactory } from './runner.ts';

const { values } = parseArgs({
  options: {
    map: { type: 'string', default: 'alpha' },
    n: { type: 'string', default: '400' },
    seed: { type: 'string', default: '21' },
    variant: { type: 'string', default: 'B' },
    modifier: { type: 'string', default: 'none' },
    a: { type: 'string', default: 'role' },
    b: { type: 'string', default: '' },
    json: { type: 'boolean', default: false },
    unused: { type: 'string', default: '' },
  },
});

/** "role", "strong", or "strong-focus" style names: a base bot minus some of its features. */
function bot(name: string): BotFactory {
  const [base, ...without] = name.split('-no-');
  const off: BotOptions = {
    ...Object.fromEntries(without.map((w) => [w, false])),
    ...(values.unused ? { unused: values.unused.split(',') as CardId[] } : {}),
  };
  if (base === 'role') return (s) => roleBot(s, off);
  if (base === 'strong') return (s) => strongBot(s, off);
  if (base === 'nocards') return (s) => roleBot(s, { cards: false });
  throw new Error(`unknown bot ${name}`);
}

const a = values.a;
const b = values.b || a;
const records = run({
  map: values.map,
  matches: Number(values.n),
  seed: Number(values.seed),
  variant: values.variant as Variant,
  modifier: values.modifier as Modifier,
  bots: [bot(a), bot(b)],
  swapSeats: a !== b,
});
const m = metrics(records);
if (values.json) console.log(JSON.stringify(m, null, 1));
else console.log(report(`${values.map}, variant ${values.variant}, modifier ${values.modifier}, ${a} vs ${b}`, m));
