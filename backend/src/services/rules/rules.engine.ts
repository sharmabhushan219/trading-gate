import { Candle } from '../angel/angel.service.js';
import { getRSISignal, calculateRSI } from '../indicators/rsi.service.js';
import { calculateEMA, calculateMACD, getMACDSignal } from '../indicators/macd.service.js';

export type Direction = 'LONG' | 'SHORT';
export type GateStatus = 'LOCKED' | 'READY' | 'OPEN';
export type RuleName = 'trend' | 'rsi' | 'macd' | 'resistance' | 'breakout';

export interface RuleResult {
  passed: boolean;
  message: string;
}

export interface DirectionalFeatureVector {
  trendStrength: number;
  rsiStrength: number;
  macdStrength: number;
  levelPressure: number;
  breakoutStrength: number;
  volatilityCompression: number;
  rangeExpansion: number;
  volumeSpike: number;
  candleBodyStrength: number;
}

export interface PredictionLearning {
  sampleSize: number;
  winRate: number | null;
  influencePercent: number;
  status: 'COLD_START' | 'LEARNING' | 'ADAPTED';
}

export interface PredictionResult {
  bias: Direction | null;
  sharpMoveProbability: number;
  directionConfidence: number;
  readiness: 'LOW' | 'BUILDING' | 'HIGH';
  summary: string;
  reasons: string[];
  learning: PredictionLearning;
  features: {
    long: DirectionalFeatureVector;
    short: DirectionalFeatureVector;
  };
}

export interface GateResult {
  status: GateStatus;
  direction: Direction | null;
  rules: {
    trend: RuleResult;
    rsi: RuleResult;
    macd: RuleResult;
    resistance: RuleResult;
    breakout: RuleResult;
  };
  resistance: number | null;
  support: number | null;
  entryPrice: number | null;
  stopLoss: number | null;
  target: number | null;
  prediction: PredictionResult;
  enabledRules: RuleName[];
  currentPrice: number | null;
}

interface EvaluateGateOptions {
  selectedRules?: RuleName[];
}

const DEFAULT_RULES: RuleName[] = ['trend', 'rsi', 'macd', 'resistance', 'breakout'];

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const average = (values: number[]) =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;

const normalize = (value: number, scale: number) =>
  clamp(scale === 0 ? 0 : value / scale, 0, 1);

const getFeatureScore = (features: DirectionalFeatureVector) =>
  features.trendStrength * 0.19 +
  features.rsiStrength * 0.12 +
  features.macdStrength * 0.14 +
  features.levelPressure * 0.12 +
  features.breakoutStrength * 0.15 +
  features.volatilityCompression * 0.08 +
  features.rangeExpansion * 0.1 +
  features.volumeSpike * 0.06 +
  features.candleBodyStrength * 0.04;

const getEmptyPrediction = (summary: string): PredictionResult => ({
  bias: null,
  sharpMoveProbability: 0,
  directionConfidence: 0,
  readiness: 'LOW',
  summary,
  reasons: [summary],
  learning: {
    sampleSize: 0,
    winRate: null,
    influencePercent: 0,
    status: 'COLD_START',
  },
  features: {
    long: {
      trendStrength: 0,
      rsiStrength: 0,
      macdStrength: 0,
      levelPressure: 0,
      breakoutStrength: 0,
      volatilityCompression: 0,
      rangeExpansion: 0,
      volumeSpike: 0,
      candleBodyStrength: 0,
    },
    short: {
      trendStrength: 0,
      rsiStrength: 0,
      macdStrength: 0,
      levelPressure: 0,
      breakoutStrength: 0,
      volatilityCompression: 0,
      rangeExpansion: 0,
      volumeSpike: 0,
      candleBodyStrength: 0,
    },
  },
});

const buildPredictionSummary = (
  bias: Direction | null,
  sharpMoveProbability: number,
  directionConfidence: number
) => {
  if (!bias) {
    return 'Momentum is mixed, so the next sharp move has no reliable direction yet.';
  }

  return `${Math.round(sharpMoveProbability)}% chance of a sharp ${bias.toLowerCase()} move with ${Math.round(directionConfidence)}% direction confidence.`;
};

export function evaluateGate(
  candles: Candle[],
  options: EvaluateGateOptions = {}
): GateResult {
  const enabledRules =
    options.selectedRules && options.selectedRules.length > 0
      ? DEFAULT_RULES.filter(rule => options.selectedRules?.includes(rule))
      : DEFAULT_RULES;

  if (candles.length < 30) {
    return {
      status: 'LOCKED',
      direction: null,
      rules: {
        trend: { passed: false, message: 'Not enough data' },
        rsi: { passed: false, message: 'Not enough data' },
        macd: { passed: false, message: 'Not enough data' },
        resistance: { passed: false, message: 'Not enough data' },
        breakout: { passed: false, message: 'Not enough data' },
      },
      resistance: null,
      support: null,
      entryPrice: null,
      stopLoss: null,
      target: null,
      prediction: getEmptyPrediction('Not enough candle history to predict sharp movement.'),
      enabledRules,
      currentPrice: null,
    };
  }

  const closes = candles.map(candle => candle.close);
  const volumes = candles.map(candle => candle.volume);
  const ranges = candles.map(candle => Math.max(candle.high - candle.low, 0.01));
  const latest = candles[candles.length - 1];
  const previous = candles[candles.length - 2];

  const ema20 = calculateEMA(closes, 20);
  const emaValue = ema20[ema20.length - 1];
  const trendSignal: Direction | null =
    latest.close > emaValue ? 'LONG' : latest.close < emaValue ? 'SHORT' : null;

  const rsiValues = calculateRSI(closes);
  const latestRsi = rsiValues[rsiValues.length - 1] ?? 50;
  const rsiSignal = getRSISignal(closes);

  const { macdLine, signalLine } = calculateMACD(closes);
  const alignedMacdLine = macdLine.slice(-signalLine.length);
  const latestMacd = alignedMacdLine[alignedMacdLine.length - 1] ?? 0;
  const latestSignal = signalLine[signalLine.length - 1] ?? 0;
  const latestHistogram = latestMacd - latestSignal;
  const macdSignal = getMACDSignal(closes);

  const recentHighs = candles.slice(-22, -2).map(candle => candle.high);
  const recentLows = candles.slice(-22, -2).map(candle => candle.low);
  const resistance = Math.max(...recentHighs);
  const support = Math.min(...recentLows);

  const breakoutLong = latest.close > resistance && previous.close <= resistance;
  const breakoutShort = latest.close < support && previous.close >= support;

  const priorCompressionRanges = ranges.slice(-7, -1);
  const baselineRanges = ranges.slice(-25, -7);
  const recentAverageRange = average(priorCompressionRanges) || average(ranges.slice(-10)) || 1;
  const baselineAverageRange = average(baselineRanges) || recentAverageRange || 1;
  const volatilityCompression = clamp(
    1 - recentAverageRange / (baselineAverageRange || 1),
    0,
    1
  );

  const latestRange = Math.max(latest.high - latest.low, 0.01);
  const rangeExpansion = normalize(latestRange, recentAverageRange * 1.8);
  const recentAverageVolume = average(volumes.slice(-10, -1)) || latest.volume || 1;
  const volumeSpike = normalize(latest.volume, recentAverageVolume * 1.8);
  const candleBodyStrength = normalize(
    Math.abs(latest.close - latest.open),
    latestRange * 0.85
  );

  const avgAbsHistogram =
    average(alignedMacdLine.map((value, index) => Math.abs(value - (signalLine[index] ?? 0)))) || 0.01;
  const longFeatures: DirectionalFeatureVector = {
    trendStrength: normalize(Math.max(latest.close - emaValue, 0), recentAverageRange * 1.5),
    rsiStrength: normalize(Math.max(latestRsi - 50, 0), 18),
    macdStrength: normalize(Math.max(latestHistogram, 0), avgAbsHistogram * 1.8),
    levelPressure: clamp(1 - Math.max(resistance - latest.close, 0) / (recentAverageRange * 2.2), 0, 1),
    breakoutStrength: breakoutLong
      ? 1
      : normalize(Math.max(latest.close - resistance, 0), recentAverageRange * 1.2),
    volatilityCompression,
    rangeExpansion,
    volumeSpike,
    candleBodyStrength,
  };

  const shortFeatures: DirectionalFeatureVector = {
    trendStrength: normalize(Math.max(emaValue - latest.close, 0), recentAverageRange * 1.5),
    rsiStrength: normalize(Math.max(50 - latestRsi, 0), 18),
    macdStrength: normalize(Math.max(-latestHistogram, 0), avgAbsHistogram * 1.8),
    levelPressure: clamp(1 - Math.max(latest.close - support, 0) / (recentAverageRange * 2.2), 0, 1),
    breakoutStrength: breakoutShort
      ? 1
      : normalize(Math.max(support - latest.close, 0), recentAverageRange * 1.2),
    volatilityCompression,
    rangeExpansion,
    volumeSpike,
    candleBodyStrength,
  };

  const longScore = getFeatureScore(longFeatures);
  const shortScore = getFeatureScore(shortFeatures);
  const directionalGap = Math.abs(longScore - shortScore);
  const bias: Direction | null =
    directionalGap < 0.05 ? null : longScore > shortScore ? 'LONG' : 'SHORT';
  const dominantScore = Math.max(longScore, shortScore);
  const pressureScore = Math.max(longFeatures.levelPressure, shortFeatures.levelPressure);
  const breakoutScore = Math.max(longFeatures.breakoutStrength, shortFeatures.breakoutStrength);

  const sharpMoveProbability = clamp(
    (dominantScore * 0.62 +
      volatilityCompression * 0.12 +
      rangeExpansion * 0.1 +
      volumeSpike * 0.08 +
      pressureScore * 0.04 +
      breakoutScore * 0.04) *
      100,
    1,
    99
  );
  const directionConfidence = clamp(
    (0.48 + directionalGap * 0.9 + dominantScore * 0.18) * 100,
    1,
    99
  );

  const reasons: string[] = [];
  if (dominantScore >= 0.62 && bias) {
    reasons.push(`Trend and momentum currently favour ${bias.toLowerCase()} continuation`);
  }
  if (volatilityCompression >= 0.3) {
    reasons.push('Price has been compressing, which often precedes a sharp release');
  }
  if (rangeExpansion >= 0.55) {
    reasons.push('The latest candle expanded beyond the recent average range');
  }
  if (volumeSpike >= 0.55) {
    reasons.push('Volume is expanding with the move');
  }
  if (bias === 'LONG' && longFeatures.levelPressure >= 0.72) {
    reasons.push('Price is pressing close to resistance');
  }
  if (bias === 'SHORT' && shortFeatures.levelPressure >= 0.72) {
    reasons.push('Price is pressing close to support');
  }
  if (reasons.length === 0) {
    reasons.push('Signals are present, but the move still needs stronger expansion or confirmation');
  }

  const prediction: PredictionResult = {
    bias,
    sharpMoveProbability,
    directionConfidence,
    readiness:
      sharpMoveProbability >= 75 ? 'HIGH' : sharpMoveProbability >= 55 ? 'BUILDING' : 'LOW',
    summary: buildPredictionSummary(bias, sharpMoveProbability, directionConfidence),
    reasons: reasons.slice(0, 4),
    learning: {
      sampleSize: 0,
      winRate: null,
      influencePercent: 0,
      status: 'COLD_START',
    },
    features: {
      long: longFeatures,
      short: shortFeatures,
    },
  };

  const trendRule = {
    passed: trendSignal !== null,
    message:
      trendSignal === 'LONG'
        ? `Price is above the 20 EMA (${emaValue.toFixed(2)})`
        : trendSignal === 'SHORT'
          ? `Price is below the 20 EMA (${emaValue.toFixed(2)})`
          : 'Price is sitting on the 20 EMA',
  };
  const rsiRule = {
    passed: rsiSignal !== 'NEUTRAL',
    message: `RSI is ${latestRsi.toFixed(1)} (${rsiSignal})`,
  };
  const macdRule = {
    passed: macdSignal !== 'NEUTRAL',
    message: `MACD histogram is ${latestHistogram.toFixed(2)} (${macdSignal})`,
  };

  const coreSignals: Record<'trend' | 'rsi' | 'macd', Direction | null> = {
    trend: trendSignal,
    rsi: rsiSignal === 'NEUTRAL' ? null : rsiSignal,
    macd: macdSignal === 'NEUTRAL' ? null : macdSignal,
  };
  const selectedCoreSignals = (enabledRules.filter(rule =>
    ['trend', 'rsi', 'macd'].includes(rule)
  ) as Array<'trend' | 'rsi' | 'macd'>).map(rule => coreSignals[rule]);

  const alignedLong =
    selectedCoreSignals.length > 0 && selectedCoreSignals.every(signal => signal === 'LONG');
  const alignedShort =
    selectedCoreSignals.length > 0 && selectedCoreSignals.every(signal => signal === 'SHORT');

  let direction: Direction | null = null;
  if (alignedLong) {
    direction = 'LONG';
  } else if (alignedShort) {
    direction = 'SHORT';
  } else if (selectedCoreSignals.length === 0) {
    direction = prediction.bias;
  }

  const resistanceRule: RuleResult = {
    passed: direction !== null,
    message:
      direction === 'SHORT'
        ? `Support to watch: ${support.toFixed(2)}`
        : direction === 'LONG'
          ? `Resistance to watch: ${resistance.toFixed(2)}`
          : `Resistance ${resistance.toFixed(2)} | Support ${support.toFixed(2)}`,
  };
  const breakoutRule: RuleResult = {
    passed:
      direction === 'LONG'
        ? breakoutLong
        : direction === 'SHORT'
          ? breakoutShort
          : breakoutLong || breakoutShort,
    message: breakoutLong
      ? `Breakout above ${resistance.toFixed(2)}`
      : breakoutShort
        ? `Breakdown below ${support.toFixed(2)}`
        : direction === 'SHORT'
          ? `Waiting for a breakdown below ${support.toFixed(2)}`
          : direction === 'LONG'
            ? `Waiting for a breakout above ${resistance.toFixed(2)}`
            : `Waiting for direction to align near ${support.toFixed(2)} / ${resistance.toFixed(2)}`,
  };

  const allRules = {
    trend: trendRule,
    rsi: rsiRule,
    macd: macdRule,
    resistance: resistanceRule,
    breakout: breakoutRule,
  };

  const enabledResults = enabledRules.map(rule => allRules[rule]);
  const allEnabledRulesPassed = enabledResults.every(rule => rule.passed);
  const nonBreakoutRulesPassed = enabledRules
    .filter(rule => rule !== 'breakout')
    .every(rule => allRules[rule].passed);

  let status: GateStatus = 'LOCKED';
  if (direction && allEnabledRulesPassed) {
    status = 'OPEN';
  } else if (direction && nonBreakoutRulesPassed) {
    status = 'READY';
  }

  let entryPrice: number | null = null;
  let stopLoss: number | null = null;
  let target: number | null = null;

  if (status === 'OPEN') {
    entryPrice = latest.close;
    if (direction === 'LONG') {
      stopLoss = latest.low;
      target = entryPrice + (entryPrice - stopLoss) * 2;
    } else {
      stopLoss = latest.high;
      target = entryPrice - (stopLoss - entryPrice) * 2;
    }
  }

  return {
    status,
    direction,
    rules: allRules,
    resistance,
    support,
    entryPrice,
    stopLoss,
    target,
    prediction,
    enabledRules,
    currentPrice: latest.close,
  };
}
