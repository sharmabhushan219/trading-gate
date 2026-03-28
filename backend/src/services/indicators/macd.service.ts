export function calculateEMA(values: number[], period: number): number[] {
  const ema: number[] = [];
  const multiplier = 2 / (period + 1);

  // First EMA = simple average of first N values
  const firstEMA = values.slice(0, period).reduce((a, b) => a + b) / period;
  ema.push(firstEMA);

  // Each subsequent EMA
  for (let i = period; i < values.length; i++) {
    ema.push((values[i] - ema[ema.length - 1]) * multiplier + ema[ema.length - 1]);
  }

  return ema;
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

export function getMACDSignal(closes: number[]): 'LONG' | 'SHORT' | 'NEUTRAL' {
  const { macdLine, signalLine } = calculateMACD(closes);

  if (macdLine.length < 2 || signalLine.length < 2) return 'NEUTRAL';

  const macd = macdLine[macdLine.length - 1];
  const signal = signalLine[signalLine.length - 1];

  if (macd > signal) return 'LONG';   // above signal = bullish
  if (macd < signal) return 'SHORT';  // below signal = bearish

  return 'NEUTRAL';
}
