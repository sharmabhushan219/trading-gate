interface PriceDataPoint {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface PredictionResult {
  predictedPrice: number;
  confidence: number;
  timeframe: string;
  trend: 'bullish' | 'bearish' | 'neutral';
  supportLevel: number;
  resistanceLevel: number;
  technicalIndicators: {
    rsi: number;
    macd: number;
    ema: number;
  };
}

class PricePredictionService {
  private predictionCache: Map<string, PredictionResult> = new Map();
  private cacheExpiry: number = 15 * 60 * 1000; // 15 minutes

  /**
   * Calculate Simple Moving Average (SMA)
   */
  private calculateSMA(data: number[], period: number): number {
    if (data.length < period) return 0;
    const slice = data.slice(-period);
    return slice.reduce((sum, val) => sum + val, 0) / period;
  }

  /**
   * Calculate Exponential Moving Average (EMA)
   */
  private calculateEMA(data: number[], period: number): number {
    if (data.length < period) return 0;
    
    const multiplier = 2 / (period + 1);
    let ema = this.calculateSMA(data.slice(0, period), period);
    
    for (let i = period; i < data.length; i++) {
      ema = (data[i] - ema) * multiplier + ema;
    }
    
    return ema;
  }

  /**
   * Calculate Relative Strength Index (RSI)
   */
  private calculateRSI(data: number[], period: number = 14): number {
    if (data.length < period + 1) return 50;
    
    let gains = 0;
    let losses = 0;
    
    for (let i = data.length - period; i < data.length; i++) {
      const change = data[i] - data[i - 1];
      if (change > 0) {
        gains += change;
      } else {
        losses -= change;
      }
    }
    
    const avgGain = gains / period;
    const avgLoss = losses / period;
    
    if (avgLoss === 0) return 100;
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  }

  /**
   * Calculate MACD
   */
  private calculateMACD(data: number[]): number {
    if (data.length < 26) return 0;
    
    const ema12 = this.calculateEMA(data, 12);
    const ema26 = this.calculateEMA(data, 26);
    
    return ema12 - ema26;
  }

  /**
   * Find support and resistance levels
   */
  private findSupportResistance(data: PriceDataPoint[]): {
    support: number;
    resistance: number;
  } {
    if (data.length < 20) {
      const prices = data.map(d => d.close);
      return {
        support: Math.min(...prices) * 0.98,
        resistance: Math.max(...prices) * 1.02
      };
    }

    const recentData = data.slice(-50);
    const highs = recentData.map(d => d.high);
    const lows = recentData.map(d => d.low);
    
    // Find local maxima and minima
    const localMaxima: number[] = [];
    const localMinima: number[] = [];
    
    for (let i = 2; i < highs.length - 2; i++) {
      if (highs[i] > highs[i - 1] && highs[i] > highs[i - 2] && 
          highs[i] > highs[i + 1] && highs[i] > highs[i + 2]) {
        localMaxima.push(highs[i]);
      }
      if (lows[i] < lows[i - 1] && lows[i] < lows[i - 2] && 
          lows[i] < lows[i + 1] && lows[i] < lows[i + 2]) {
        localMinima.push(lows[i]);
      }
    }
    
    const resistance = localMaxima.length > 0 
      ? localMaxima.reduce((sum, val) => sum + val, 0) / localMaxima.length
      : Math.max(...highs);
    
    const support = localMinima.length > 0
      ? localMinima.reduce((sum, val) => sum + val, 0) / localMinima.length
      : Math.min(...lows);
    
    return { support, resistance };
  }

  /**
   * Predict next price using multiple technical indicators
   */
  async predictPrice(
    symbol: string,
    historicalData: PriceDataPoint[],
    timeframe: string = '1D'
  ): Promise<PredictionResult> {
    const cacheKey = `${symbol}-${timeframe}`;
    const cached = this.predictionCache.get(cacheKey);
    
    if (cached && Date.now() - this.hashText(cacheKey).length < this.cacheExpiry) {
      return cached;
    }

    if (historicalData.length < 20) {
      throw new Error('Insufficient historical data for prediction');
    }

    const closes = historicalData.map(d => d.close);
    const currentPrice = closes[closes.length - 1];
    
    // Calculate technical indicators
    const rsi = this.calculateRSI(closes);
    const macd = this.calculateMACD(closes);
    const ema = this.calculateEMA(closes, 20);
    
    const { support, resistance } = this.findSupportResistance(historicalData);
    
    // Determine trend based on multiple factors
    let trend: 'bullish' | 'bearish' | 'neutral';
    let predictedPrice: number;
    let confidence: number;

    const bullishSignals = [
      rsi < 30, // Oversold
      macd > 0, // Positive momentum
      currentPrice > ema, // Above EMA
      currentPrice > support * 1.02 // Near support
    ].filter(Boolean).length;

    const bearishSignals = [
      rsi > 70, // Overbought
      macd < 0, // Negative momentum
      currentPrice < ema, // Below EMA
      currentPrice < resistance * 0.98 // Near resistance
    ].filter(Boolean).length;

    if (bullishSignals > bearishSignals + 1) {
      trend = 'bullish';
      const upside = (resistance - currentPrice) * 0.5;
      predictedPrice = currentPrice + upside;
      confidence = 0.5 + (bullishSignals / 4) * 0.3;
    } else if (bearishSignals > bullishSignals + 1) {
      trend = 'bearish';
      const downside = (currentPrice - support) * 0.5;
      predictedPrice = currentPrice - downside;
      confidence = 0.5 + (bearishSignals / 4) * 0.3;
    } else {
      trend = 'neutral';
      predictedPrice = currentPrice;
      confidence = 0.4;
    }

    // Add some randomness to prediction (simulating market uncertainty)
    const volatility = this.calculateVolatility(closes);
    const randomFactor = (Math.random() - 0.5) * volatility * 0.3;
    predictedPrice = predictedPrice * (1 + randomFactor);

    // Ensure predicted price is within reasonable bounds
    predictedPrice = Math.max(support, Math.min(resistance, predictedPrice));
    confidence = Math.min(0.85, Math.max(0.3, confidence));

    const result: PredictionResult = {
      predictedPrice: Number(predictedPrice.toFixed(2)),
      confidence: Number(confidence.toFixed(2)),
      timeframe,
      trend,
      supportLevel: Number(support.toFixed(2)),
      resistanceLevel: Number(resistance.toFixed(2)),
      technicalIndicators: {
        rsi: Number(rsi.toFixed(2)),
        macd: Number(macd.toFixed(2)),
        ema: Number(ema.toFixed(2))
      }
    };

    this.predictionCache.set(cacheKey, result);
    return result;
  }

  /**
   * Calculate price volatility
   */
  private calculateVolatility(data: number[]): number {
    if (data.length < 2) return 0;
    
    const returns: number[] = [];
    for (let i = 1; i < data.length; i++) {
      returns.push((data[i] - data[i - 1]) / data[i - 1]);
    }
    
    const mean = returns.reduce((sum, val) => sum + val, 0) / returns.length;
    const squaredDiffs = returns.map(val => Math.pow(val - mean, 2));
    const variance = squaredDiffs.reduce((sum, val) => sum + val, 0) / squaredDiffs.length;
    
    return Math.sqrt(variance);
  }

  /**
   * Generate multiple predictions for different timeframes
   */
  async generateMultiTimeframePredictions(
    symbol: string,
    dailyData: PriceDataPoint[],
    weeklyData: PriceDataPoint[],
    monthlyData: PriceDataPoint[]
  ): Promise<{
    daily: PredictionResult;
    weekly: PredictionResult;
    monthly: PredictionResult;
    overallTrend: 'strong_bullish' | 'bullish' | 'neutral' | 'bearish' | 'strong_bearish';
  }> {
    const [daily, weekly, monthly] = await Promise.all([
      this.predictPrice(symbol, dailyData, '1D'),
      this.predictPrice(symbol, weeklyData, '1W'),
      this.predictPrice(symbol, monthlyData, '1M')
    ]);

    // Determine overall trend
    const bullishCount = [daily, weekly, monthly].filter(p => p.trend === 'bullish').length;
    const bearishCount = [daily, weekly, monthly].filter(p => p.trend === 'bearish').length;
    
    let overallTrend: 'strong_bullish' | 'bullish' | 'neutral' | 'bearish' | 'strong_bearish';
    
    if (bullishCount === 3) {
      overallTrend = 'strong_bullish';
    } else if (bullishCount === 2) {
      overallTrend = 'bullish';
    } else if (bearishCount === 3) {
      overallTrend = 'strong_bearish';
    } else if (bearishCount === 2) {
      overallTrend = 'bearish';
    } else {
      overallTrend = 'neutral';
    }

    return { daily, weekly, monthly, overallTrend };
  }

  /**
   * Simple hash function for caching
   */
  private hashText(text: string): string {
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString(36);
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.predictionCache.clear();
  }
}

export default new PricePredictionService();
