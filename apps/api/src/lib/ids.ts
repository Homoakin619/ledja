import { Types } from 'mongoose';
import { notFound } from './errors.js';

export const isOid = (id: unknown): id is string => typeof id === 'string' && Types.ObjectId.isValid(id) && /^[a-f\d]{24}$/i.test(id);

/** Parses a route/body id; a malformed id is indistinguishable from a missing one. */
export function oid(id: string, what = 'Resource'): Types.ObjectId {
  if (!isOid(id)) throw notFound(what);
  return new Types.ObjectId(id);
}
