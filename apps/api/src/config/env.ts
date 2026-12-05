import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().startsWith('mongodb', 'MONGODB_URI must be a mongodb:// or mongodb+srv:// URI'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  WEB_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  MAIL_FROM: z.string().default('Ledger <no-reply@ledger.local>'),
  BREVO_API_KEY: z.string().optional().default(''),

  // Google OAuth 2.0 Credentials for Gmail Bank Alert Email Reader
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_REDIRECT_URI: z.string().optional().default('http://localhost:4000/api/webhooks/google/callback'),

  /**
   * Which engine answers in the in-app assistant:
   *   auto   → bloopy when BLOOPY_* is configured, else claude when ANTHROPIC_API_KEY is set, else off
   *   bloopy → the external Bloopy agent platform
   *   claude → the built-in Claude tool loop
   *   off    → assistant disabled (the tools API, MCP server and /agent routes still work)
   */
  ASSISTANT_PROVIDER: z.enum(['auto', 'bloopy', 'claude', 'off']).default('auto'),

  // Built-in Claude engine
  ANTHROPIC_API_KEY: z.string().optional().default(''),
  ASSISTANT_MODEL: z.string().default('claude-opus-5'),
  /** Server-side refusal fallback ("default" routing). Set to "off" to disable. */
  ASSISTANT_FALLBACKS: z.enum(['default', 'off']).default('default'),
  /** Optional effort override: low | medium | high | xhigh | max. Empty uses the model default. */
  ASSISTANT_EFFORT: z.enum(['', 'low', 'medium', 'high', 'xhigh', 'max']).default(''),

  // Bloopy agent platform (runtime API, tenant-scoped key)
  BLOOPY_BASE_URL: z.string().optional().default(''),
  BLOOPY_API_KEY: z.string().optional().default(''),
  BLOOPY_AGENT_ID: z.string().optional().default(''),
  BLOOPY_CHANNEL: z.enum(['web', 'api']).default('api'),
  BLOOPY_TIMEOUT_MS: z.coerce.number().int().positive().default(90_000),

  /**
   * Shared secret that external agent platforms (Bloopy, …) send as `x-api-key`
   * to call Ledger's machine-to-machine tool routes under /agent/v1. Empty disables them.
   */
  AGENT_TOOLS_API_KEY: z.string().optional().default(''),
  /**
   * How external agent platforms identify the user (sent as the conversation's customerRef):
   *   email  → the user's sign-in email (readable in the platform's traces)
   *   opaque → a random, rotatable reference (lu_…) that reveals nothing if seen
   * Opaque references issued earlier keep resolving in either mode.
   */
  AGENT_USER_REF: z.enum(['email', 'opaque']).default('email'),
  /** Public base URL of this API, used when generating tool definitions for external platforms. */
  PUBLIC_API_URL: z.string().optional().default(''),

  // Cowrywise Embed Integration
  WEALTH_PROVIDER: z.enum(['mock', 'cowrywise']).default('mock'),
  COWRYWISE_CLIENT_ID: z.string().optional().default(''),
  COWRYWISE_CLIENT_SECRET: z.string().optional().default(''),
  COWRYWISE_BASE_URL: z.string().optional().default(''),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:\n', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
