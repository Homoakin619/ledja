// Env must exist before config/env.ts is imported by the app.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-123456';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI ?? 'mongodb://localhost:27017/ledger_test?replicaSet=rs0';
process.env.SMTP_HOST = '';
process.env.AGENT_TOOLS_API_KEY = 'test-agent-tools-key-0123456789';
