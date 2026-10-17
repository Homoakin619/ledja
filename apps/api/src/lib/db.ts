import mongoose from 'mongoose';

mongoose.set('strictQuery', true);

export async function connectDb(uri: string) {
  // Indexes are built by `npm run db:indexes` in production rather than on every boot.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, maxPoolSize: 20, autoIndex: process.env.NODE_ENV !== 'production' });
  return mongoose.connection;
}

export async function disconnectDb() {
  await mongoose.disconnect();
}

/** Runs `fn` inside a multi-document transaction (Atlas and replica sets support this). */
export async function withTransaction<T>(fn: (session: mongoose.ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
