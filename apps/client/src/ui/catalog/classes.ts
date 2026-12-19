import type { ClassId } from '@coreheist/rules';
import type { IconName } from '../icons.ts';

/** How each class looks. Typed over every `ClassId`, so a new class without a look does not compile. */
export const CLASS_LOOKS: Readonly<Record<ClassId, { readonly icon: IconName }>> = {
  runner: { icon: 'runner' },
  scout: { icon: 'scout' },
  guard: { icon: 'guard' },
};
