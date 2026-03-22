import { calculateEMA } from "./macd.service.js";

export function calculateRSI(closes: number[], period: number = 14): number[] {
  const rsi: number[] = [];

  if (closes.length < period + 1) return rsi;

  // Step 1 — calculate gains and losses between each candle
  const changes = closes.map((close, i) => 
    i === 0 ? 0 : close - closes[i - 1]
  );

  const gains = changes.map(c => c > 0 ? c : 0);
  const losses = changes.map(c => c < 0 ? Math.abs(c) : 0);

  // Step 2 — first average gain/loss over the period
  let avgGain = gains.slice(1, period + 1).reduce((a, b) => a + b) / period;
  let avgLoss = losses.slice(1, period + 1).reduce((a, b) => a + b) / period;

  // Step 3 — calculate RSI for each subsequent candle
  for (let i = period; i < closes.length; i++) {
    if (i > period) {
      avgGain = (avgGain * (period - 1) + gains[i]) / period;
      avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
    }

    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    rsi.push(100 - (100 / (1 + rs)));
  }

  return rsi;
}

// Check if RSI just crossed above/below a level
export function getRSISignal(closes: number[]): 'LONG' | 'SHORT' | 'NEUTRAL' {
  const rsi = calculateRSI(closes);
  if (rsi.length < 2) return 'NEUTRAL';

  const current = rsi[rsi.length - 1];
  const previous = rsi[rsi.length - 2];

  // Crossed above 50 → bullish
  if (previous < 50 && current >= 50) return 'LONG';
  
  // Crossed below 50 → bearish
  if (previous > 50 && current <= 50) return 'SHORT';

  return 'NEUTRAL';
}

export function calculateMACD(closes: number[]): {
  macdLine: number[];
  signalLine: number[];
} {
  const ema12 = calculateEMA(closes, 12);
  const ema26 = calculateEMA(closes, 26);
  const diff = ema12.length - ema26.length;
  const alignedEma12 = ema12.slice(diff);
  const macdLine = alignedEma12.map((v, i) => v - ema26[i]);
  const signalLine = calculateEMA(macdLine, 9);
  return { macdLine, signalLine };
}
