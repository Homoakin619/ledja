/** Creates/updates every index declared on the models. Run once per deploy (autoIndex is off in production). */
import { env } from '../config/env.js';
import { connectDb, disconnectDb } from '../lib/db.js';
import * as models from '../models/index.js';

await connectDb(env.MONGODB_URI);
for (const [name, model] of Object.entries(models)) {
  if (typeof model === 'function' && 'syncIndexes' in model) {
    const dropped = await (model as unknown as { syncIndexes: () => Promise<string[]> }).syncIndexes();
    console.log(`✓ ${name}${dropped.length ? ` (dropped stale: ${dropped.join(', ')})` : ''}`);
  }
}
await disconnectDb();
