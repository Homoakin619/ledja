import { env } from '../../../config/env.js';
import { createBloopyProvider } from './bloopy.js';
import { createClaudeProvider, type StreamTurn } from './claude.js';
import type { AssistantProvider } from './types.js';

export type ProviderId = AssistantProvider['id'];

/** Tests swap providers wholesale; production builds them from env. */
let overrides: Partial<Record<ProviderId, AssistantProvider>> = {};
let cache: Partial<Record<ProviderId, AssistantProvider>> = {};

export function setProvidersForTests(p: Partial<Record<ProviderId, AssistantProvider>>, claudeStream?: StreamTurn) {
  overrides = { ...p, ...(claudeStream ? { claude: { ...createClaudeProvider(claudeStream), isConfigured: () => true } } : {}) };
  cache = {};
}

export function getProvider(id: ProviderId): AssistantProvider {
  if (overrides[id]) return overrides[id]!;
  cache[id] ??= id === 'bloopy' ? createBloopyProvider() : createClaudeProvider();
  return cache[id]!;
}

/**
 * The provider new conversations start on.
 * `auto` prefers the external platform when configured, then the built-in engine.
 */
export function activeProvider(): AssistantProvider | null {
  const choice = env.ASSISTANT_PROVIDER;
  if (choice === 'off') return null;
  if (choice !== 'auto') {
    const p = getProvider(choice);
    return p.isConfigured() ? p : null;
  }
  for (const id of ['bloopy', 'claude'] as const) {
    const p = getProvider(id);
    if (p.isConfigured()) return p;
  }
  return null;
}
