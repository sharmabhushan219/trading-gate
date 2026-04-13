import type {
  Direction,
  DirectionalFeatureVector,
  GateResult,
  PredictionLearning,
} from './rules.engine.js';
import type { LearningOutcome } from '../../models/trade-learning.model.js';

export interface TradeLearningSnapshot {
  tradeId: string;
  direction: Direction;
  trendStrength: number;
  rsiStrength: number;
  macdStrength: number;
  levelPressure: number;
  breakoutStrength: number;
  volatilityCompression: number;
  rangeExpansion: number;
  volumeSpike: number;
  candleBodyStrength: number;
  sharpMoveProbability: number;
  directionConfidence: number;
  outcome: LearningOutcome;
  pnl?: number | null;
}

const FEATURE_KEYS: Array<keyof DirectionalFeatureVector> = [
  'trendStrength',
  'rsiStrength',
  'macdStrength',
  'levelPressure',
  'breakoutStrength',
  'volatilityCompression',
  'rangeExpansion',
  'volumeSpike',
  'candleBodyStrength',
];

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const average = (values: number[]) =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;

const averageFeatureVector = (snapshots: TradeLearningSnapshot[]): DirectionalFeatureVector => ({
  trendStrength: average(snapshots.map(snapshot => snapshot.trendStrength)),
  rsiStrength: average(snapshots.map(snapshot => snapshot.rsiStrength)),
  macdStrength: average(snapshots.map(snapshot => snapshot.macdStrength)),
  levelPressure: average(snapshots.map(snapshot => snapshot.levelPressure)),
  breakoutStrength: average(snapshots.map(snapshot => snapshot.breakoutStrength)),
  volatilityCompression: average(snapshots.map(snapshot => snapshot.volatilityCompression)),
  rangeExpansion: average(snapshots.map(snapshot => snapshot.rangeExpansion)),
  volumeSpike: average(snapshots.map(snapshot => snapshot.volumeSpike)),
  candleBodyStrength: average(snapshots.map(snapshot => snapshot.candleBodyStrength)),
});

const similarityScore = (
  current: DirectionalFeatureVector,
  profile: DirectionalFeatureVector
) => average(FEATURE_KEYS.map(key => 1 - Math.abs(current[key] - profile[key])));

const describeLearningStatus = (sampleSize: number, winRate: number | null): PredictionLearning['status'] => {
  if (sampleSize < 3 || winRate === null) {
    return 'COLD_START';
  }

  if (sampleSize < 8) {
    return 'LEARNING';
  }

  return 'ADAPTED';
};

export const classifyOutcome = (pnl: number | null | undefined): LearningOutcome => {
  if (pnl === null || pnl === undefined) {
    return 'PENDING';
  }

  if (pnl > 0) {
    return 'WIN';
  }

  if (pnl < 0) {
    return 'LOSS';
  }

  return 'FLAT';
};

export const createTradeLearningSnapshot = (
  gate: GateResult,
  tradeId: string,
  direction: Direction
): TradeLearningSnapshot => {
  const features = direction === 'LONG' ? gate.prediction.features.long : gate.prediction.features.short;

  return {
    tradeId,
    direction,
    trendStrength: features.trendStrength,
    rsiStrength: features.rsiStrength,
    macdStrength: features.macdStrength,
    levelPressure: features.levelPressure,
    breakoutStrength: features.breakoutStrength,
    volatilityCompression: features.volatilityCompression,
    rangeExpansion: features.rangeExpansion,
    volumeSpike: features.volumeSpike,
    candleBodyStrength: features.candleBodyStrength,
    sharpMoveProbability: gate.prediction.sharpMoveProbability,
    directionConfidence: gate.prediction.directionConfidence,
    outcome: 'PENDING',
    pnl: null,
  };
};

export const applyOutcomeLearning = (
  gate: GateResult,
  snapshots: TradeLearningSnapshot[]
): GateResult => {
  const direction = gate.prediction.bias;

  if (!direction) {
    return {
      ...gate,
      prediction: {
        ...gate.prediction,
        learning: {
          sampleSize: 0,
          winRate: null,
          influencePercent: 0,
          status: 'COLD_START',
        },
      },
    };
  }

  const directionalSnapshots = snapshots.filter(
    snapshot => snapshot.direction === direction && snapshot.outcome !== 'PENDING'
  );
  const wins = directionalSnapshots.filter(snapshot => snapshot.outcome === 'WIN');
  const nonWins = directionalSnapshots.filter(snapshot => snapshot.outcome !== 'WIN');
  const sampleSize = directionalSnapshots.length;
  const winRate = sampleSize > 0 ? wins.length / sampleSize : null;
  const learningStrength = clamp(sampleSize / 12, 0, 1);
  const currentFeatures =
    direction === 'LONG' ? gate.prediction.features.long : gate.prediction.features.short;

  let adaptiveEdge = 0;
  if (wins.length > 0) {
    const winProfile = averageFeatureVector(wins);
    const nonWinProfile =
      nonWins.length > 0
        ? averageFeatureVector(nonWins)
        : {
            trendStrength: 0.5,
            rsiStrength: 0.5,
            macdStrength: 0.5,
            levelPressure: 0.5,
            breakoutStrength: 0.5,
            volatilityCompression: 0.5,
            rangeExpansion: 0.5,
            volumeSpike: 0.5,
            candleBodyStrength: 0.5,
          };

    const winSimilarity = similarityScore(currentFeatures, winProfile);
    const nonWinSimilarity = similarityScore(currentFeatures, nonWinProfile);
    adaptiveEdge = clamp((winSimilarity - nonWinSimilarity) * learningStrength, -0.18, 0.18);
  }

  const sharpMoveProbability = clamp(
    gate.prediction.sharpMoveProbability + adaptiveEdge * 20,
    1,
    99
  );
  const directionConfidence = clamp(
    gate.prediction.directionConfidence + adaptiveEdge * 18,
    1,
    99
  );
  const learning: PredictionLearning = {
    sampleSize,
    winRate,
    influencePercent: Math.round(adaptiveEdge * 100),
    status: describeLearningStatus(sampleSize, winRate),
  };

  const reasons = [...gate.prediction.reasons];
  if (learning.sampleSize > 0 && learning.influencePercent !== 0) {
    const tone = learning.influencePercent > 0 ? 'supports' : 'warns against';
    reasons.unshift(
      `Learned history ${tone} this ${direction.toLowerCase()} setup (${learning.sampleSize} closed trades)`
    );
  }

  return {
    ...gate,
    prediction: {
      ...gate.prediction,
      sharpMoveProbability,
      directionConfidence,
      learning,
      reasons: reasons.slice(0, 4),
      summary: `${Math.round(sharpMoveProbability)}% chance of a sharp ${direction.toLowerCase()} move with ${Math.round(directionConfidence)}% direction confidence.`,
    },
  };
};
