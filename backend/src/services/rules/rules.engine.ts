import { Candle } from '../angel/angel.service.js';
import { getRSISignal } from '../indicators/rsi.service.js';
import { calculateEMA, getMACDSignal } from '../indicators/macd.service.js';

export type Direction = 'LONG' | 'SHORT';
export type GateStatus = 'LOCKED' | 'READY' | 'OPEN';

export interface RuleResult {
    passed: boolean;
    message: string;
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
}

export function evaluateGate(candles: Candle[]): GateResult {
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
        };
    }
    const closes = candles.map(c => c.close);
    const latest = candles[candles.length - 1];
    const previous = candles[candles.length - 2];

    // Rule 1 — Trend: is price above/below 20 EMA?
    // Hint: calculate EMA(closes, 20), check if latest close is above or below
    const ema20 = calculateEMA(closes, 20);
    // Rule 2 — RSI: getRSISignal(closes)
    const rsiSignal = getRSISignal(closes);
    // Rule 3 — MACD: getMACDSignal(closes)
    const macdSignal = getMACDSignal(closes);
    // Rule 4 — Resistance: find the highest high from last 20 candles
    // (excluding the last 2 candles)
    // Hint: candles.slice(-22, -2)
    const recentHighs = candles.slice(-22, -2).map(c => c.high);
    const recentLows = candles.slice(-22, -2).map(c => c.low);
    const resistance = Math.max(...recentHighs);
    const support = Math.min(...recentLows);
    // Rule 5 — Breakout: did the latest candle CLOSE above resistance?
    // For SHORT: did it close BELOW support?
    const breakoutLong = latest.close > resistance && previous.close <= resistance;
    const breakoutShort = latest.close < support && previous.close >= support;
    // Determine direction — all 3 indicators must agree
    // Determine gate status:
    //   OPEN   → all 5 rules pass
    //   READY  → rules 1,2,3 pass but no breakout yet
    //   LOCKED → indicators don't agree
    const indicatorsAgreeLong = rsiSignal === 'LONG' && macdSignal === 'LONG' && latest.close > ema20[ema20.length - 1];
    const indicatorsAgreeShort = rsiSignal === 'SHORT' && macdSignal === 'SHORT' && latest.close < ema20[ema20.length - 1];
    const direction = indicatorsAgreeLong ? 'LONG' : indicatorsAgreeShort ? 'SHORT' : null;
    const trendRule = { passed: direction !== null, message: direction ? `Trend is ${direction}` : 'No clear trend' };
    const rsiRule = { passed: rsiSignal !== 'NEUTRAL', message: `RSI signal is ${rsiSignal}` };
    const macdRule = { passed: macdSignal !== 'NEUTRAL', message: `MACD signal is ${macdSignal}` };
    const resistanceRule = { passed: true, message: `Resistance at ${resistance.toFixed(2)}` };
    const breakoutRule = { passed: breakoutLong || breakoutShort, message: breakoutLong ? 'Breakout above resistance!' : breakoutShort ? 'Breakdown below support!' : 'No breakout yet' };

    let status: GateStatus = 'LOCKED';
    if (direction && breakoutRule.passed) {
        status = 'OPEN';
    } else if (direction) {
        status = 'READY';
    }

    // Calculate entry, SL, target if OPEN
    let entryPrice: number | null = null;
    let stopLoss: number | null = null;
    let target: number | null = null;
    if (status === 'OPEN') {
        entryPrice = latest.close;
        if (direction === 'LONG') {
            stopLoss = latest.low;
            target = entryPrice + (entryPrice - stopLoss) * 2; // 1:2 RR
        } else {
            stopLoss = latest.high;
            target = entryPrice - (stopLoss - entryPrice) * 2; // 1:2 RR
        }
    }

    return {
        status,
        direction,
        rules: {
            trend: trendRule,
            rsi: rsiRule,
            macd: macdRule,
            resistance: resistanceRule,
            breakout: breakoutRule
        },
        resistance,
        support,
        entryPrice,
        stopLoss,
        target
    };
    // Calculate entry, SL, target if OPEN
    // entry = latest.close
    // stopLoss = latest.low (for LONG) or latest.high (for SHORT)
    // target = entry + (entry - stopLoss) * 2  (1:2 RR)

}