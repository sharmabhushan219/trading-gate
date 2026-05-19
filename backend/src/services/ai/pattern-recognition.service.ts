interface PriceDataPoint {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface Pattern {
  name: string;
  type: 'bullish' | 'bearish' | 'neutral';
  confidence: number;
  description: string;
  entryPrice?: number;
  targetPrice?: number;
  stopLoss?: number;
}

class PatternRecognitionService {
  private patternCache: Map<string, Pattern[]> = new Map();
  private cacheExpiry: number = 10 * 60 * 1000; // 10 minutes

  /**
   * Detect candlestick patterns
   */
  async detectCandlestickPatterns(data: PriceDataPoint[]): Promise<Pattern[]> {
    if (data.length < 5) return [];

    const patterns: Pattern[] = [];
    const recent = data.slice(-20); // Analyze last 20 candles

    // Doji pattern
    const lastCandle = recent[recent.length - 1];
    const bodySize = Math.abs(lastCandle.close - lastCandle.open);
    const range = lastCandle.high - lastCandle.low;
    
    if (range > 0 && bodySize / range < 0.1) {
      patterns.push({
        name: 'Doji',
        type: 'neutral',
        confidence: 0.7,
        description: 'Market indecision, potential reversal signal'
      });
    }

    // Hammer pattern (bullish reversal)
    if (this.isHammer(lastCandle)) {
      patterns.push({
        name: 'Hammer',
        type: 'bullish',
        confidence: 0.75,
        description: 'Bullish reversal pattern at support level',
        entryPrice: lastCandle.close,
        targetPrice: lastCandle.close * 1.05,
        stopLoss: lastCandle.low
      });
    }

    // Shooting Star pattern (bearish reversal)
    if (this.isShootingStar(lastCandle)) {
      patterns.push({
        name: 'Shooting Star',
        type: 'bearish',
        confidence: 0.75,
        description: 'Bearish reversal pattern at resistance level',
        entryPrice: lastCandle.close,
        targetPrice: lastCandle.close * 0.95,
        stopLoss: lastCandle.high
      });
    }

    // Engulfing patterns
    if (recent.length >= 2) {
      const prevCandle = recent[recent.length - 2];
      
      // Bullish Engulfing
      if (this.isBullishEngulfing(prevCandle, lastCandle)) {
        patterns.push({
          name: 'Bullish Engulfing',
          type: 'bullish',
          confidence: 0.8,
          description: 'Strong bullish reversal signal',
          entryPrice: lastCandle.close,
          targetPrice: lastCandle.close * 1.06,
          stopLoss: prevCandle.low
        });
      }

      // Bearish Engulfing
      if (this.isBearishEngulfing(prevCandle, lastCandle)) {
        patterns.push({
          name: 'Bearish Engulfing',
          type: 'bearish',
          confidence: 0.8,
          description: 'Strong bearish reversal signal',
          entryPrice: lastCandle.close,
          targetPrice: lastCandle.close * 0.94,
          stopLoss: prevCandle.high
        });
      }
    }

    // Morning Star (3-candle bullish pattern)
    if (recent.length >= 3) {
      if (this.isMorningStar(recent.slice(-3))) {
        patterns.push({
          name: 'Morning Star',
          type: 'bullish',
          confidence: 0.85,
          description: 'Strong bullish reversal pattern',
          entryPrice: lastCandle.close,
          targetPrice: lastCandle.close * 1.08,
          stopLoss: recent[recent.length - 3].low
        });
      }

      // Evening Star (3-candle bearish pattern)
      if (this.isEveningStar(recent.slice(-3))) {
        patterns.push({
          name: 'Evening Star',
          type: 'bearish',
          confidence: 0.85,
          description: 'Strong bearish reversal pattern',
          entryPrice: lastCandle.close,
          targetPrice: lastCandle.close * 0.92,
          stopLoss: recent[recent.length - 3].high
        });
      }
    }

    return patterns;
  }

  /**
   * Detect chart patterns (support/resistance, trend lines)
   */
  async detectChartPatterns(data: PriceDataPoint[]): Promise<Pattern[]> {
    if (data.length < 30) return [];

    const patterns: Pattern[] = [];
    const recent = data.slice(-100);

    // Double Bottom pattern
    const doubleBottom = this.detectDoubleBottom(recent);
    if (doubleBottom) {
      patterns.push({
        name: 'Double Bottom',
        type: 'bullish',
        confidence: 0.8,
        description: 'Bullish reversal pattern at key support level',
        entryPrice: doubleBottom.neckline,
        targetPrice: doubleBottom.neckline * 1.1,
        stopLoss: doubleBottom.bottom
      });
    }

    // Double Top pattern
    const doubleTop = this.detectDoubleTop(recent);
    if (doubleTop) {
      patterns.push({
        name: 'Double Top',
        type: 'bearish',
        confidence: 0.8,
        description: 'Bearish reversal pattern at key resistance level',
        entryPrice: doubleTop.neckline,
        targetPrice: doubleTop.neckline * 0.9,
        stopLoss: doubleTop.top
      });
    }

    // Head and Shoulders
    const headAndShoulders = this.detectHeadAndShoulders(recent);
    if (headAndShoulders) {
      patterns.push({
        name: 'Head and Shoulders',
        type: 'bearish',
        confidence: 0.85,
        description: 'Major bearish reversal pattern',
        entryPrice: headAndShoulders.neckline,
        targetPrice: headAndShoulders.neckline * 0.88,
        stopLoss: headAndShoulders.head
      });
    }

    // Ascending Triangle
    const ascendingTriangle = this.detectAscendingTriangle(recent);
    if (ascendingTriangle) {
      patterns.push({
        name: 'Ascending Triangle',
        type: 'bullish',
        confidence: 0.75,
        description: 'Bullish continuation pattern',
        entryPrice: ascendingTriangle.upperLine,
        targetPrice: ascendingTriangle.upperLine * 1.05,
        stopLoss: ascendingTriangle.lowerLine
      });
    }

    // Descending Triangle
    const descendingTriangle = this.detectDescendingTriangle(recent);
    if (descendingTriangle) {
      patterns.push({
        name: 'Descending Triangle',
        type: 'bearish',
        confidence: 0.75,
        description: 'Bearish continuation pattern',
        entryPrice: descendingTriangle.lowerLine,
        targetPrice: descendingTriangle.lowerLine * 0.95,
        stopLoss: descendingTriangle.upperLine
      });
    }

    return patterns;
  }

  /**
   * Detect trend patterns
   */
  async detectTrendPatterns(data: PriceDataPoint[]): Promise<Pattern[]> {
    if (data.length < 20) return [];

    const patterns: Pattern[] = [];
    const closes = data.map(d => d.close);
    
    // Calculate trend using linear regression
    const trend = this.calculateTrend(closes);
    
    if (trend.slope > 0.01 && trend.rSquared > 0.7) {
      patterns.push({
        name: 'Uptrend',
        type: 'bullish',
        confidence: trend.rSquared,
        description: 'Strong upward trend detected',
        entryPrice: closes[closes.length - 1],
        targetPrice: closes[closes.length - 1] * (1 + trend.slope * 10),
        stopLoss: closes[closes.length - 1] * 0.97
      });
    } else if (trend.slope < -0.01 && trend.rSquared > 0.7) {
      patterns.push({
        name: 'Downtrend',
        type: 'bearish',
        confidence: trend.rSquared,
        description: 'Strong downward trend detected',
        entryPrice: closes[closes.length - 1],
        targetPrice: closes[closes.length - 1] * (1 + trend.slope * 10),
        stopLoss: closes[closes.length - 1] * 1.03
      });
    }

    // Detect consolidation (sideways movement)
    if (Math.abs(trend.slope) < 0.005 && trend.rSquared < 0.3) {
      patterns.push({
        name: 'Consolidation',
        type: 'neutral',
        confidence: 0.6,
        description: 'Price consolidating, waiting for breakout'
      });
    }

    return patterns;
  }

  /**
   * Combine all pattern detection methods
   */
  async detectAllPatterns(symbol: string, data: PriceDataPoint[]): Promise<{
    candlestickPatterns: Pattern[];
    chartPatterns: Pattern[];
    trendPatterns: Pattern[];
    overallSentiment: 'bullish' | 'bearish' | 'neutral';
    strongestPattern: Pattern | null;
  }> {
    const cacheKey = symbol;
    const cached = this.patternCache.get(cacheKey);
    
    if (cached && Date.now() - this.hashText(cacheKey).length < this.cacheExpiry) {
      const candlestickPatterns = cached.filter(p => 
        ['Doji', 'Hammer', 'Shooting Star', 'Bullish Engulfing', 'Bearish Engulfing', 'Morning Star', 'Evening Star'].includes(p.name)
      );
      const chartPatterns = cached.filter(p => 
        ['Double Bottom', 'Double Top', 'Head and Shoulders', 'Ascending Triangle', 'Descending Triangle'].includes(p.name)
      );
      const trendPatterns = cached.filter(p => 
        ['Uptrend', 'Downtrend', 'Consolidation'].includes(p.name)
      );
      
      return {
        candlestickPatterns,
        chartPatterns,
        trendPatterns,
        overallSentiment: this.calculateOverallSentiment(cached),
        strongestPattern: cached.reduce((strongest, current) => 
          current.confidence > strongest.confidence ? current : strongest, cached[0] || null
        )
      };
    }

    const [candlestickPatterns, chartPatterns, trendPatterns] = await Promise.all([
      this.detectCandlestickPatterns(data),
      this.detectChartPatterns(data),
      this.detectTrendPatterns(data)
    ]);

    const allPatterns = [...candlestickPatterns, ...chartPatterns, ...trendPatterns];
    
    const result = {
      candlestickPatterns,
      chartPatterns,
      trendPatterns,
      overallSentiment: this.calculateOverallSentiment(allPatterns),
      strongestPattern: allPatterns.length > 0 
        ? allPatterns.reduce((strongest, current) => 
            current.confidence > strongest.confidence ? current : strongest
          )
        : null
    };

    this.patternCache.set(cacheKey, allPatterns);
    return result;
  }

  // Helper methods for pattern detection

  private isHammer(candle: PriceDataPoint): boolean {
    const bodySize = Math.abs(candle.close - candle.open);
    const lowerWick = Math.min(candle.open, candle.close) - candle.low;
    const upperWick = candle.high - Math.max(candle.open, candle.close);
    const range = candle.high - candle.low;
    
    return range > 0 && 
           lowerWick > bodySize * 2 && 
           upperWick < bodySize * 0.5 &&
           bodySize / range < 0.3;
  }

  private isShootingStar(candle: PriceDataPoint): boolean {
    const bodySize = Math.abs(candle.close - candle.open);
    const upperWick = candle.high - Math.max(candle.open, candle.close);
    const lowerWick = Math.min(candle.open, candle.close) - candle.low;
    const range = candle.high - candle.low;
    
    return range > 0 && 
           upperWick > bodySize * 2 && 
           lowerWick < bodySize * 0.5 &&
           bodySize / range < 0.3;
  }

  private isBullishEngulfing(prev: PriceDataPoint, current: PriceDataPoint): boolean {
    const prevBody = Math.abs(prev.close - prev.open);
    const currentBody = Math.abs(current.close - current.open);
    
    return prev.close < prev.open && // Previous is bearish
           current.close > current.open && // Current is bullish
           current.open < prev.close && // Current opens below previous close
           current.close > prev.open && // Current closes above previous open
           currentBody > prevBody; // Current body engulfs previous
  }

  private isBearishEngulfing(prev: PriceDataPoint, current: PriceDataPoint): boolean {
    const prevBody = Math.abs(prev.close - prev.open);
    const currentBody = Math.abs(current.close - current.open);
    
    return prev.close > prev.open && // Previous is bullish
           current.close < current.open && // Current is bearish
           current.open > prev.close && // Current opens above previous close
           current.close < prev.open && // Current closes below previous open
           currentBody > prevBody; // Current body engulfs previous
  }

  private isMorningStar(candles: PriceDataPoint[]): boolean {
    const first = candles[0];
    const second = candles[1];
    const third = candles[2];
    
    return first.close < first.open && // First is bearish
           Math.abs(second.close - second.open) / (second.high - second.low) < 0.3 && // Second is small body (doji-like)
           third.close > third.open && // Third is bullish
           third.close > (first.open + first.close) / 2; // Third closes above middle of first candle
  }

  private isEveningStar(candles: PriceDataPoint[]): boolean {
    const first = candles[0];
    const second = candles[1];
    const third = candles[2];
    
    return first.close > first.open && // First is bullish
           Math.abs(second.close - second.open) / (second.high - second.low) < 0.3 && // Second is small body (doji-like)
           third.close < third.open && // Third is bearish
           third.close < (first.open + first.close) / 2; // Third closes below middle of first candle
  }

  private detectDoubleBottom(data: PriceDataPoint[]): { bottom: number; neckline: number } | null {
    const lows = data.map(d => d.low);
    const recentLows = lows.slice(-50);
    
    // Find two distinct lows with similar prices
    const minima: number[] = [];
    for (let i = 2; i < recentLows.length - 2; i++) {
      if (recentLows[i] < recentLows[i - 1] && recentLows[i] < recentLows[i - 2] &&
          recentLows[i] < recentLows[i + 1] && recentLows[i] < recentLows[i + 2]) {
        minima.push(recentLows[i]);
      }
    }
    
    if (minima.length >= 2) {
      const sortedMinima = [...minima].sort((a, b) => a - b);
      const bottom = sortedMinima[0];
      const secondBottom = sortedMinima[1];
      
      if (Math.abs(bottom - secondBottom) / bottom < 0.02) {
        const neckline = Math.max(...data.slice(-10).map(d => d.high));
        return { bottom, neckline };
      }
    }
    
    return null;
  }

  private detectDoubleTop(data: PriceDataPoint[]): { top: number; neckline: number } | null {
    const highs = data.map(d => d.high);
    const recentHighs = highs.slice(-50);
    
    const maxima: number[] = [];
    for (let i = 2; i < recentHighs.length - 2; i++) {
      if (recentHighs[i] > recentHighs[i - 1] && recentHighs[i] > recentHighs[i - 2] &&
          recentHighs[i] > recentHighs[i + 1] && recentHighs[i] > recentHighs[i + 2]) {
        maxima.push(recentHighs[i]);
      }
    }
    
    if (maxima.length >= 2) {
      const sortedMaxima = [...maxima].sort((a, b) => b - a);
      const top = sortedMaxima[0];
      const secondTop = sortedMaxima[1];
      
      if (Math.abs(top - secondTop) / top < 0.02) {
        const neckline = Math.min(...data.slice(-10).map(d => d.low));
        return { top, neckline };
      }
    }
    
    return null;
  }

  private detectHeadAndShoulders(data: PriceDataPoint[]): { head: number; neckline: number } | null {
    // Simplified head and shoulders detection
    const highs = data.map(d => d.high);
    const recentHighs = highs.slice(-100);
    
    const maxima: { value: number; index: number }[] = [];
    for (let i = 2; i < recentHighs.length - 2; i++) {
      if (recentHighs[i] > recentHighs[i - 1] && recentHighs[i] > recentHighs[i - 2] &&
          recentHighs[i] > recentHighs[i + 1] && recentHighs[i] > recentHighs[i + 2]) {
        maxima.push({ value: recentHighs[i], index: i });
      }
    }
    
    if (maxima.length >= 3) {
      const sorted = maxima.sort((a, b) => b.value - a.value);
      const head = sorted[0].value;
      const leftShoulder = sorted[1].value;
      const rightShoulder = sorted[2].value;
      
      if (head > leftShoulder && head > rightShoulder &&
          Math.abs(leftShoulder - rightShoulder) / leftShoulder < 0.05) {
        const neckline = Math.min(...data.slice(-20).map(d => d.low));
        return { head, neckline };
      }
    }
    
    return null;
  }

  private detectAscendingTriangle(data: PriceDataPoint[]): { upperLine: number; lowerLine: number } | null {
    const highs = data.slice(-30).map(d => d.high);
    const lows = data.slice(-30).map(d => d.low);
    
    const upperLine = Math.max(...highs.slice(-10));
    const lowerLine = Math.min(...lows.slice(-10));
    
    // Check if lows are rising while highs are flat
    const recentLows = lows.slice(-10);
    const earlierLows = lows.slice(-20, -10);
    
    const avgRecentLow = recentLows.reduce((a, b) => a + b, 0) / recentLows.length;
    const avgEarlierLow = earlierLows.reduce((a, b) => a + b, 0) / earlierLows.length;
    
    if (avgRecentLow > avgEarlierLow * 1.01) {
      return { upperLine, lowerLine };
    }
    
    return null;
  }

  private detectDescendingTriangle(data: PriceDataPoint[]): { upperLine: number; lowerLine: number } | null {
    const highs = data.slice(-30).map(d => d.high);
    const lows = data.slice(-30).map(d => d.low);
    
    const upperLine = Math.max(...highs.slice(-10));
    const lowerLine = Math.min(...lows.slice(-10));
    
    // Check if highs are falling while lows are flat
    const recentHighs = highs.slice(-10);
    const earlierHighs = highs.slice(-20, -10);
    
    const avgRecentHigh = recentHighs.reduce((a, b) => a + b, 0) / recentHighs.length;
    const avgEarlierHigh = earlierHighs.reduce((a, b) => a + b, 0) / earlierHighs.length;
    
    if (avgRecentHigh < avgEarlierHigh * 0.99) {
      return { upperLine, lowerLine };
    }
    
    return null;
  }

  private calculateTrend(data: number[]): { slope: number; rSquared: number } {
    const n = data.length;
    if (n < 2) return { slope: 0, rSquared: 0 };
    
    const xValues = Array.from({ length: n }, (_, i) => i);
    const yValues = data;
    
    const sumX = xValues.reduce((a, b) => a + b, 0);
    const sumY = yValues.reduce((a, b) => a + b, 0);
    const sumXY = xValues.reduce((sum, x, i) => sum + x * yValues[i], 0);
    const sumX2 = xValues.reduce((sum, x) => sum + x * x, 0);
    const sumY2 = yValues.reduce((sum, y) => sum + y * y, 0);
    
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;
    
    // Calculate R-squared
    const yMean = sumY / n;
    const ssTotal = yValues.reduce((sum, y) => sum + Math.pow(y - yMean, 2), 0);
    const ssResidual = yValues.reduce((sum, y, i) => {
      const predicted = slope * i + intercept;
      return sum + Math.pow(y - predicted, 2);
    }, 0);
    
    const rSquared = ssTotal > 0 ? 1 - ssResidual / ssTotal : 0;
    
    return { slope, rSquared };
  }

  private calculateOverallSentiment(patterns: Pattern[]): 'bullish' | 'bearish' | 'neutral' {
    if (patterns.length === 0) return 'neutral';
    
    const bullishCount = patterns.filter(p => p.type === 'bullish').length;
    const bearishCount = patterns.filter(p => p.type === 'bearish').length;
    
    if (bullishCount > bearishCount + 1) return 'bullish';
    if (bearishCount > bullishCount + 1) return 'bearish';
    return 'neutral';
  }

  private hashText(text: string): string {
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString(36);
  }

  clearCache(): void {
    this.patternCache.clear();
  }
}

export default new PatternRecognitionService();
