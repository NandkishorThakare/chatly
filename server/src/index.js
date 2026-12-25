import http from 'node:http';
import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { ensureAdmin } from './services/bootstrap.service.js';
import { initSocket } from './sockets/index.js';

async function main() {
  await connectDB(env.mongoUri);
  console.log('[db] Connected to MongoDB');
  await ensureAdmin();

  const app = createApp();
  const server = http.createServer(app);
  const io = initSocket(server);

  server.listen(env.port, () => {
    console.log(`[server] Chatly API running on http://localhost:${env.port} (${env.nodeEnv})`);
    console.log(`[server] Allowed origins: ${env.clientUrls.join(', ')}`);
    console.log(`[server] Storage driver: ${env.storageDriver}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[server] ${signal} received, shutting down gracefully...`);
    io.close();
    server.close(async () => {
      await disconnectDB().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => console.error('[unhandledRejection]', reason));
  process.on('uncaughtException', (err) => {
    console.error('[uncaughtException]', err);
    shutdown('uncaughtException');
  });
}

main().catch((err) => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});
