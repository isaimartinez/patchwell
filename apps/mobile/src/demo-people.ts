import type { Role } from '@/api/types';

/**
 * Demo data, not a rule: the sample people the seed creates. Signing in sends the email and the
 * build's brand, and the API answers with who they are.
 */
export const demoPeople: readonly { name: string; role: Role; email: string }[] = [
  { name: 'Morgan', role: 'customer', email: 'morgan@patchwell.test' },
  { name: 'Dana', role: 'pro', email: 'dana@patchwell.test' },
  { name: 'Kai', role: 'pro', email: 'kai@patchwell.test' },
];
