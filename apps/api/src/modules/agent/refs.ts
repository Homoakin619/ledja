import { env } from '../../config/env.js';
import { generateToken } from '../../lib/tokens.js';
import { User } from '../../models/index.js';

/**
 * The identifier external agent platforms use for a user (their conversation
 * customerRef), per AGENT_USER_REF: the sign-in email, or an opaque reference.
 */

/** Prefix makes opaque Ledger references recognisable in external platforms' traces. */
const PREFIX = 'lu_';
const OPAQUE = /^lu_[\w-]{20,64}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}$/;

/** Returns the identifier to hand an agent platform for this user. */
export async function getAgentRef(userId: string): Promise<string> {
  if (env.AGENT_USER_REF === 'email') {
    const user = await User.findById(userId).select('email').lean();
    return user!.email;
  }
  const existing = await User.findById(userId).select('agentRef').lean();
  if (existing?.agentRef) return existing.agentRef;
  // Conditional set: concurrent first calls converge on a single value.
  await User.updateOne({ _id: userId, agentRef: { $exists: false } }, { $set: { agentRef: `${PREFIX}${generateToken(24)}` } });
  const user = await User.findById(userId).select('agentRef').lean();
  return user!.agentRef!;
}

/**
 * Resolves an identifier back to a user id, or null if unknown or malformed.
 * Opaque references always resolve (so conversations started before a mode switch
 * keep working); emails resolve only in email mode.
 */
export async function userIdForAgentRef(ref: string): Promise<string | null> {
  const value = ref.trim();
  if (OPAQUE.test(value)) {
    const user = await User.findOne({ agentRef: value }).select('_id').lean();
    return user ? String(user._id) : null;
  }
  if (env.AGENT_USER_REF === 'email' && EMAIL.test(value)) {
    const user = await User.findOne({ email: value.toLowerCase() }).select('_id').lean();
    return user ? String(user._id) : null;
  }
  return null;
}

/** Issues a fresh opaque reference, cutting off anything holding the old one. */
export async function rotateAgentRef(userId: string): Promise<string> {
  const ref = `${PREFIX}${generateToken(24)}`;
  await User.updateOne({ _id: userId }, { $set: { agentRef: ref } });
  return ref;
}
