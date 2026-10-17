import { buildApp } from './app.js';
import { env } from './config/env.js';
import { connectDb, disconnectDb } from './lib/db.js';
import { startBackgroundSyncWorker } from './modules/webhooks/syncWorker.js';

await connectDb(env.MONGODB_URI);
const app = await buildApp();

const shutdown = async (signal: string) => {
  app.log.info(`${signal} received, shutting down`);
  await app.close();
  await disconnectDb();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await app.listen({ port: env.PORT, host: '0.0.0.0' });

// Start recurring 15-minute background email alert sync worker daemon
startBackgroundSyncWorker(15 * 60 * 1000);
