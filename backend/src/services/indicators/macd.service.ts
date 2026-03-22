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

export function getMACDSignal(closes: number[]): 'LONG' | 'SHORT' | 'NEUTRAL' {
  // Step 1 — calculate 12 EMA and 26 EMA
  const ema12 = calculateEMA(closes, 12);
  const ema26 = calculateEMA(closes, 26);
  const diff = ema12.length - ema26.length;
  const alignedEma12 = ema12.slice(diff); // trim the extra values from start
  // Step 2 — MACD line = 12 EMA - 26 EMA (align lengths first!)
  const macdLine = alignedEma12.map((v, i) => v - ema26[i]);
  // Step 3 — Signal line = 9 EMA of MACD line
  const signalLine = calculateEMA(macdLine, 9);
  // Step 4 — check if MACD crossed above/below signal
  // return 'LONG', 'SHORT', or 'NEUTRAL'
    if (macdLine.length < 2 || signalLine.length < 2) return 'NEUTRAL'; 
    const macd = macdLine[macdLine.length - 1];
    const signal = signalLine[signalLine.length - 1];
    const prevMacd = macdLine[macdLine.length - 2];
    const prevSignal = signalLine[signalLine.length - 2];
    if (prevMacd < prevSignal && macd > signal) return 'LONG';   // just crossed up
    if (prevMacd > prevSignal && macd < signal) return 'SHORT';
    return 'NEUTRAL';
}