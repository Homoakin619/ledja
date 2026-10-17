import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { withTransaction } from '../../lib/db.js';
import { badRequest, unauthorized } from '../../lib/errors.js';
import { Account, ApiToken, Budget, Category, Conversation, ImportBatch, PasswordResetToken, Rule, Session, Transaction, User, type UserDoc } from '../../models/index.js';
import { publicUser, verifyPassword } from './service.js';

export async function meRoutes(app: FastifyInstance) {
  app.get('/', async (req) => {
    const user = await User.findById(req.userId).lean<UserDoc>();
    if (!user) throw unauthorized();
    return publicUser(user);
  });

  app.patch('/', async (req) => {
    const body = z
      .object({
        name: z.string().trim().min(1).max(80).optional(),
        baseCurrency: z.string().trim().toUpperCase().length(3).optional(),
      })
      .parse(req.body);
    const user = await User.findByIdAndUpdate(req.userId, body, { new: true }).lean<UserDoc>();
    if (!user) throw unauthorized();
    return publicUser(user);
  });

  /** Permanently deletes the user and every record they own. */
  app.delete('/', async (req, reply) => {
    const { password } = z.object({ password: z.string().min(1) }).parse(req.body);
    if (!(await verifyPassword(req.userId, password))) throw badRequest('Password is incorrect', 'INVALID_PASSWORD');
    const userId = req.userId;
    await withTransaction(async (session) => {
      for (const model of [Transaction, ImportBatch, Budget, Rule, Category, Account, Session, PasswordResetToken, ApiToken, Conversation] as const) {
        await (model as typeof Transaction).deleteMany({ userId }, { session });
      }
      await User.deleteOne({ _id: userId }, { session });
    });
    reply.clearCookie('ledger_rt', { path: '/api/auth' });
    return { ok: true };
  });
}
