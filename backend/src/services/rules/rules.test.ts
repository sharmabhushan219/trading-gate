import angelService from '../angel/angel.service.js';
import { evaluateGate } from './rules.engine.js';

const userId = 'test-user';
const clientId = process.env.ANGEL_CLIENT_ID || '';
const pin = process.env.ANGEL_PIN || '';

await angelService.login(userId, clientId, pin);

const candles = await angelService.getCandles(
  userId,
  'SBIN',
  '2026-03-17 09:15',
  '2026-03-21 15:30'
);

console.log(`Got ${candles.length} candles`);

const result = evaluateGate(candles);

console.log('\n🚦 GATE STATUS:', result.status);
console.log('📊 Direction:', result.direction);
console.log('📈 Support:', result.support);
console.log('📉 Resistance:', result.resistance);
console.log('\n📋 Rules:');
Object.entries(result.rules).forEach(([rule, res]) => {
  console.log(`  ${res.passed ? '✅' : '❌'} ${rule}: ${res.message}`);
});

if (result.status === 'OPEN') {
  console.log('\n💰 Trade Setup:');
  console.log(`  Entry:     ${result.entryPrice}`);
  console.log(`  Stop Loss: ${result.stopLoss}`);
  console.log(`  Target:    ${result.target}`);
}
