import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { unauthorized } from '../lib/errors.js';
import { hashToken } from '../lib/tokens.js';
import { ApiToken } from '../models/index.js';

/** Personal access tokens look like `ldg_pat_<48 url-safe chars>`. */
export const PAT_PREFIX = 'ldg_pat_';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    /** Accepts a web session JWT or a personal access token. Only used on agent endpoints. */
    authenticateAgent: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    userId: string;
    /** Set when the request authenticated with a personal access token. */
    apiTokenId?: string;
  }
}

export function registerAuthGuard(app: FastifyInstance) {
  app.decorateRequest('userId', '');
  app.decorate('authenticate', async (req: FastifyRequest) => {
    try {
      const payload = await req.jwtVerify<{ sub: string }>();
      req.userId = payload.sub;
    } catch {
      throw unauthorized('Your session has expired');
    }
  });

  app.decorate('authenticateAgent', async (req: FastifyRequest) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token.startsWith(PAT_PREFIX)) {
      try {
        req.userId = (await req.jwtVerify<{ sub: string }>()).sub;
        return;
      } catch {
        throw unauthorized('Send a session token or a personal access token (ldg_pat_…) as a Bearer token');
      }
    }
    const pat = await ApiToken.findOne({ tokenHash: hashToken(token), revokedAt: null }).lean();
    if (!pat || (pat.expiresAt && pat.expiresAt < new Date())) throw unauthorized('This access token is invalid, expired or revoked');
    req.userId = String(pat.userId);
    req.apiTokenId = String(pat._id);
    // Throttled "last used" stamp: at most one write per minute per token.
    if (!pat.lastUsedAt || Date.now() - pat.lastUsedAt.getTime() > 60_000) {
      void ApiToken.updateOne({ _id: pat._id }, { lastUsedAt: new Date() }).exec();
    }
  });
}
