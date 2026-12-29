import { vi } from 'vitest';

export function waitFor<T>(look: () => T | Promise<T>): Promise<T> {
  return vi.waitFor(look, { timeout: 5_000, interval: 25 });
}
