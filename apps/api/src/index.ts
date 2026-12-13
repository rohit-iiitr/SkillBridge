import { createApp } from './app.js';
import { createNlpClient } from './clients/nlpClient.js';
import { loadEnv } from './config/env.js';
import { checkDatabase, prisma } from './lib/prisma.js';

const env = loadEnv();
const nlpClient = createNlpClient(env.NLP_SERVICE_URL, env.NLP_SERVICE_TOKEN);

const app = createApp({
  corsOrigin: env.CORS_ORIGIN,
  health: {
    database: checkDatabase,
    nlp: () => nlpClient.health(),
  },
});

const server = app.listen(env.API_PORT, () => {
  console.log(`SkillBridge API listening on http://localhost:${env.API_PORT}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received, shutting down`);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
