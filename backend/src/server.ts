import Hapi from '@hapi/hapi';
import angelService from './services/angel/angel.service.js';
import { evaluateGate } from './services/rules/rules.engine.js';

const hapiServer = Hapi.server({
  port: process.env.PORT ?? 3001,
  host: 'localhost',
  routes: {
    cors: { origin: ['*'] }
  }
});

hapiServer.route({
  method: 'GET',
  path: '/health',
  handler: () => ({ status: 'ok' })
});

hapiServer.route({
  method: 'GET',
  path: '/api/gate',
  handler: async () => {
    const now = new Date();
    const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const formatDate = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;

    const candles = await angelService.getCandles(
      formatDate(from),
      formatDate(now)
    );

    return evaluateGate(candles);
  }
});

export async function startServer() {
  await angelService.login();
  console.log('✅ AngelOne connected');
  await hapiServer.start();
  console.log(`🚀 Server running on port ${process.env.PORT ?? 3001}`);
}