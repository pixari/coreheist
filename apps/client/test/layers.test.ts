import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const eslint = new ESLint({ cwd: root });

/** Lints `code` as if it were a file at `path` under apps/client/src, and returns the messages. */
async function lint(path: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: `${root}apps/client/src/${path}` });
  return (result?.messages ?? []).filter((m) => m.ruleId === '@typescript-eslint/no-restricted-imports').map((m) => m.message);
}

describe('client layers', () => {
  it('refuses an import that goes up a layer', async () => {
    expect(await lint('ui/x.ts', "import { Session } from '../match/session.ts';\nexport const s = Session;\n")).toHaveLength(1);
    expect(await lint('match/x.ts', "import { $ } from '../ui/dom.ts';\nexport const s = $;\n")).toHaveLength(1);
    expect(await lint('board/x.ts', "import { IDLE } from '../match/input.ts';\nexport const s = IDLE;\n")).toHaveLength(1);
    expect(await lint('platform/x.ts', "import { apply } from '@coreheist/rules';\nexport const s = apply;\n")).toHaveLength(1);
    expect(await lint('screens/match/x.ts', "import * as T from 'three';\nexport const s = T;\n")).toHaveLength(1);
  });

  it('allows what the architecture allows', async () => {
    expect(await lint('screens/x.ts', "import { Session } from '../match/session.ts';\nexport const s = Session;\n")).toEqual([]);
    expect(await lint('match/x.ts', "import { BUILD } from '../platform/build.ts';\nexport const s = BUILD;\n")).toEqual([]);
    expect(await lint('ui/x.ts', "import type { CardId } from '@coreheist/rules';\nexport type S = CardId;\n")).toEqual([]);
    expect(await lint('board/x.ts', "import { TOKENS } from '../ui/tokens.ts';\nexport const s = TOKENS;\n")).toEqual([]);
  });

  it('lets ui/ use only the types of the rules', async () => {
    expect(await lint('ui/x.ts', "import { CARD_IDS } from '@coreheist/rules';\nexport const s = CARD_IDS;\n")).toHaveLength(1);
  });
});
