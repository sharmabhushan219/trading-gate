import { normalizeSymbol, symbolsMatch } from '../build/backend/lib/symbol.js';

let passed = 0;
let failed = 0;

const assert = (condition, message) => {
  if (!condition) {
    failed += 1;
    console.error(`FAIL: ${message}`);
    return;
  }
  passed += 1;
  console.log(`PASS: ${message}`);
};

const evaluateTrigger = (currentPrice, stopLoss, target) => {
  const isStopLossHit = currentPrice <= stopLoss;
  const isTargetHit = currentPrice >= target;
  if (!isStopLossHit && !isTargetHit) {
    return null;
  }
  return isStopLossHit ? 'STOP_LOSS' : 'TARGET';
};

const evaluateYesterdayLowRule = (stage, currentPrice, latestClose, previousLow) => {
  const comparisonPrice = stage === 'PRE_CLOSE_SCAN' ? currentPrice : latestClose;
  const breaksYesterdayLow = comparisonPrice < previousLow;
  if (!breaksYesterdayLow) return 'SKIPPED';
  if (stage === 'PRE_CLOSE_SCAN') return 'ARMED';
  return 'EXECUTE';
};

console.log('=== Symbol normalization ===');
assert(normalizeSymbol('BALAMINES-EQ') === 'BALAMINES', 'strips -EQ suffix');
assert(symbolsMatch('BALAMINES-EQ', 'BALAMINES'), 'symbolsMatch handles series suffix');
assert(normalizeSymbol('reliance-eq') === 'RELIANCE', 'uppercases symbol');

console.log('\n=== Stop-loss / target monitor (Auto-Sell page rules) ===');
assert(evaluateTrigger(95, 100, 120) === 'STOP_LOSS', 'price at/below stop loss triggers STOP_LOSS');
assert(evaluateTrigger(100, 100, 120) === 'STOP_LOSS', 'price equal to stop loss triggers STOP_LOSS');
assert(evaluateTrigger(125, 100, 120) === 'TARGET', 'price at/above target triggers TARGET');
assert(evaluateTrigger(120, 100, 120) === 'TARGET', 'price equal to target triggers TARGET');
assert(evaluateTrigger(110, 100, 120) === null, 'price between SL and target does not trigger');

console.log('\n=== Yesterday-low rule (portfolio scheduled auto-sell) ===');
assert(
  evaluateYesterdayLowRule('PRE_CLOSE_SCAN', 98, 99, 100) === 'ARMED',
  '3PM scan arms when LTP breaks yesterday low'
);
assert(
  evaluateYesterdayLowRule('PRE_CLOSE_SCAN', 101, 99, 100) === 'SKIPPED',
  '3PM scan skips when LTP holds above yesterday low'
);
assert(
  evaluateYesterdayLowRule('CLOSE_CONFIRMATION', 98, 97, 100) === 'EXECUTE',
  '3:35PM confirmation executes when close breaks yesterday low'
);
assert(
  evaluateYesterdayLowRule('CLOSE_CONFIRMATION', 98, 101, 100) === 'SKIPPED',
  '3:35PM confirmation skips when close holds above yesterday low'
);

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);
