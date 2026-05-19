interface UserProfile {
  userId: string;
  riskTolerance: 'conservative' | 'moderate' | 'aggressive';
  investmentHorizon: 'short' | 'medium' | 'long';
  preferredSectors: string[];
  tradingStyle: 'day' | 'swing' | 'position' | 'investor';
  averagePositionSize: number;
  winRate: number;
  totalTrades: number;
}

interface StockRecommendation {
  symbol: string;
  name: string;
  recommendation: 'strong_buy' | 'buy' | 'hold' | 'sell' | 'strong_sell';
  confidence: number;
  targetPrice: number;
  currentPrice: number;
  upsidePotential: number;
  timeHorizon: string;
  reasoning: string[];
  riskLevel: 'low' | 'medium' | 'high';
  fitScore: number; // How well it matches user profile (0-100)
}

interface MarketData {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  marketCap: string;
  sector: string;
  pe: number;
  pb: number;
  dividendYield: number;
  volatility: number;
  beta: number;
  rsi: number;
  macd: number;
  trend: 'uptrend' | 'downtrend' | 'sideways';
}

class RecommendationEngineService {
  private recommendationCache: Map<string, StockRecommendation[]> = new Map();
  private cacheExpiry: number = 60 * 60 * 1000; // 1 hour

  /**
   * Generate personalized stock recommendations
   */
  async generateRecommendations(
    userProfile: UserProfile,
    marketData: MarketData[],
    portfolioHoldings: string[] = [],
    limit: number = 10
  ): Promise<StockRecommendation[]> {
    const cacheKey = `${userProfile.userId}-${limit}`;
    const cached = this.recommendationCache.get(cacheKey);
    
    if (cached && Date.now() - this.hashText(cacheKey).length < this.cacheExpiry) {
      return cached.slice(0, limit);
    }

    // Filter out stocks already in portfolio
    const availableStocks = marketData.filter(stock => 
      !portfolioHoldings.includes(stock.symbol)
    );

    // Score each stock based on multiple factors
    const scoredStocks = availableStocks.map(stock => {
      const technicalScore = this.calculateTechnicalScore(stock);
      const fundamentalScore = this.calculateFundamentalScore(stock);
      const riskScore = this.calculateRiskScore(stock);
      const userFitScore = this.calculateUserFitScore(stock, userProfile);
      
      const overallScore = (
        technicalScore * 0.3 +
        fundamentalScore * 0.3 +
        (100 - riskScore) * 0.2 + // Lower risk is better
        userFitScore * 0.2
      );

      return {
        stock,
        technicalScore,
        fundamentalScore,
        riskScore,
        userFitScore,
        overallScore
      };
    });

    // Sort by overall score and generate recommendations
    const topStocks = scoredStocks
      .sort((a, b) => b.overallScore - a.overallScore)
      .slice(0, limit * 2); // Get more than needed for filtering

    const recommendations: StockRecommendation[] = topStocks.map(item => {
      const { stock, overallScore, riskScore, userFitScore } = item;
      
      const recommendation = this.determineRecommendation(overallScore, riskScore);
      const targetPrice = this.calculateTargetPrice(stock, recommendation);
      const upsidePotential = ((targetPrice - stock.price) / stock.price) * 100;
      const reasoning = this.generateReasoning(stock, recommendation, userProfile);
      const riskLevel = this.determineRiskLevel(riskScore);

      return {
        symbol: stock.symbol,
        name: stock.name,
        recommendation,
        confidence: Math.min(95, Math.max(50, overallScore)),
        targetPrice,
        currentPrice: stock.price,
        upsidePotential: Number(upsidePotential.toFixed(2)),
        timeHorizon: this.determineTimeHorizon(userProfile.investmentHorizon, stock.trend),
        reasoning,
        riskLevel,
        fitScore: userFitScore
      };
    });

    // Filter and sort by fit score
    const finalRecommendations = recommendations
      .filter(rec => rec.fitScore > 50)
      .sort((a, b) => b.fitScore - a.fitScore)
      .slice(0, limit);

    this.recommendationCache.set(cacheKey, finalRecommendations);
    return finalRecommendations;
  }

  /**
   * Calculate technical analysis score (0-100)
   */
  private calculateTechnicalScore(stock: MarketData): number {
    let score = 50;

    // Trend analysis
    if (stock.trend === 'uptrend') score += 20;
    else if (stock.trend === 'downtrend') score -= 20;

    // RSI analysis
    if (stock.rsi < 30) score += 15; // Oversold - buy signal
    else if (stock.rsi > 70) score -= 15; // Overbought - sell signal
    else if (stock.rsi >= 40 && stock.rsi <= 60) score += 10; // Neutral zone

    // MACD analysis
    if (stock.macd > 0) score += 10;
    else score -= 10;

    // Price momentum
    if (stock.changePercent > 2) score += 10;
    else if (stock.changePercent < -2) score -= 10;

    // Volume confirmation
    if (stock.volume > 10000000) score += 5;

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Calculate fundamental analysis score (0-100)
   */
  private calculateFundamentalScore(stock: MarketData): number {
    let score = 50;

    // P/E ratio analysis
    if (stock.pe > 0 && stock.pe < 25) score += 15; // Reasonable valuation
    else if (stock.pe > 50) score -= 10; // Overvalued

    // P/B ratio analysis
    if (stock.pb > 0 && stock.pb < 3) score += 10;
    else if (stock.pb > 5) score -= 10;

    // Dividend yield
    if (stock.dividendYield > 2) score += 10;
    else if (stock.dividendYield > 4) score += 5;

    // Market cap (prefer large caps for stability)
    const marketCapNum = this.parseMarketCap(stock.marketCap);
    if (marketCapNum > 10000) score += 10; // Large cap
    else if (marketCapNum < 1000) score -= 5; // Small cap (riskier)

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Calculate risk score (0-100, higher is riskier)
   */
  private calculateRiskScore(stock: MarketData): number {
    let risk = 50;

    // Volatility
    risk += stock.volatility * 1000;

    // Beta
    risk += Math.abs(stock.beta - 1) * 20;

    // Market cap
    const marketCapNum = this.parseMarketCap(stock.marketCap);
    if (marketCapNum < 1000) risk += 20; // Small cap risk
    else if (marketCapNum > 10000) risk -= 10; // Large cap stability

    // Sector risk (simplified)
    const highRiskSectors = ['Technology', 'Biotechnology', 'Cryptocurrency'];
    if (highRiskSectors.includes(stock.sector)) risk += 15;

    return Math.min(100, Math.max(0, risk));
  }

  /**
   * Calculate user fit score (0-100)
   */
  private calculateUserFitScore(stock: MarketData, userProfile: UserProfile): number {
    let fitScore = 50;

    // Risk tolerance alignment
    const stockRisk = this.calculateRiskScore(stock);
    const riskAlignment = this.calculateRiskAlignment(stockRisk, userProfile.riskTolerance);
    fitScore += riskAlignment * 30;

    // Sector preference
    if (userProfile.preferredSectors.includes(stock.sector)) {
      fitScore += 20;
    }

    // Trading style alignment
    if (userProfile.tradingStyle === 'investor' && stock.dividendYield > 2) {
      fitScore += 15; // Investors like dividends
    } else if (userProfile.tradingStyle === 'day' && stock.volatility > 0.02) {
      fitScore += 15; // Day traders like volatility
    }

    // Investment horizon alignment
    if (userProfile.investmentHorizon === 'long' && stock.pe < 25) {
      fitScore += 10; // Long-term investors prefer reasonable valuations
    } else if (userProfile.investmentHorizon === 'short' && stock.trend === 'uptrend') {
      fitScore += 10; // Short-term traders prefer uptrends
    }

    // Position size alignment
    if (stock.price < userProfile.averagePositionSize * 2) {
      fitScore += 10; // Stock fits within typical position size
    }

    return Math.min(100, Math.max(0, fitScore));
  }

  /**
   * Calculate risk alignment score
   */
  private calculateRiskAlignment(
    stockRisk: number,
    userRiskTolerance: 'conservative' | 'moderate' | 'aggressive'
  ): number {
    const toleranceRanges = {
      conservative: [0, 30],
      moderate: [20, 60],
      aggressive: [40, 100]
    };

    const [min, max] = toleranceRanges[userRiskTolerance];
    
    if (stockRisk >= min && stockRisk <= max) {
      return 1; // Perfect alignment
    } else if (stockRisk < min) {
      return 0.5; // Too conservative for user
    } else {
      return 0.3; // Too risky for user
    }
  }

  /**
   * Determine recommendation based on scores
   */
  private determineRecommendation(
    overallScore: number,
    riskScore: number
  ): 'strong_buy' | 'buy' | 'hold' | 'sell' | 'strong_sell' {
    if (overallScore > 80 && riskScore < 50) return 'strong_buy';
    if (overallScore > 70 && riskScore < 60) return 'buy';
    if (overallScore > 50 && overallScore < 70) return 'hold';
    if (overallScore < 40 && riskScore > 60) return 'sell';
    if (overallScore < 30 && riskScore > 70) return 'strong_sell';
    return 'hold';
  }

  /**
   * Calculate target price
   */
  private calculateTargetPrice(
    stock: MarketData,
    recommendation: string
  ): number {
    const currentPrice = stock.price;
    
    switch (recommendation) {
      case 'strong_buy':
        return currentPrice * 1.15;
      case 'buy':
        return currentPrice * 1.10;
      case 'hold':
        return currentPrice * 1.05;
      case 'sell':
        return currentPrice * 0.95;
      case 'strong_sell':
        return currentPrice * 0.90;
      default:
        return currentPrice;
    }
  }

  /**
   * Generate reasoning for recommendation
   */
  private generateReasoning(
    stock: MarketData,
    recommendation: string,
    userProfile: UserProfile
  ): string[] {
    const reasoning: string[] = [];

    // Technical reasons
    if (stock.trend === 'uptrend') {
      reasoning.push('Stock is in an uptrend');
    } else if (stock.trend === 'downtrend') {
      reasoning.push('Stock is in a downtrend');
    }

    if (stock.rsi < 30) {
      reasoning.push('RSI indicates oversold conditions - potential bounce');
    } else if (stock.rsi > 70) {
      reasoning.push('RSI indicates overbought conditions - caution advised');
    }

    if (stock.macd > 0) {
      reasoning.push('MACD shows positive momentum');
    }

    // Fundamental reasons
    if (stock.pe > 0 && stock.pe < 25) {
      reasoning.push('Attractive P/E ratio');
    } else if (stock.pe > 50) {
      reasoning.push('High P/E ratio - may be overvalued');
    }

    if (stock.dividendYield > 2) {
      reasoning.push('Attractive dividend yield');
    }

    // Risk reasons
    if (stock.volatility > 0.03) {
      reasoning.push('High volatility - suitable for active traders');
    } else if (stock.volatility < 0.01) {
      reasoning.push('Low volatility - suitable for conservative investors');
    }

    // User-specific reasons
    if (userProfile.preferredSectors.includes(stock.sector)) {
      reasoning.push(`Matches your preferred sector: ${stock.sector}`);
    }

    if (recommendation === 'strong_buy' || recommendation === 'buy') {
      reasoning.push('Strong technical and fundamental indicators');
    } else if (recommendation === 'sell' || recommendation === 'strong_sell') {
      reasoning.push('Weak technical and/or fundamental indicators');
    }

    return reasoning;
  }

  /**
   * Determine time horizon for recommendation
   */
  private determineTimeHorizon(
    userHorizon: 'short' | 'medium' | 'long',
    trend: 'uptrend' | 'downtrend' | 'sideways'
  ): string {
    if (userHorizon === 'short') return '1-3 months';
    if (userHorizon === 'medium') return '3-12 months';
    if (userHorizon === 'long') return '1-3 years';
    return '3-12 months';
  }

  /**
   * Determine risk level
   */
  private determineRiskLevel(riskScore: number): 'low' | 'medium' | 'high' {
    if (riskScore < 30) return 'low';
    if (riskScore < 60) return 'medium';
    return 'high';
  }

  /**
   * Parse market cap string to number
   */
  private parseMarketCap(marketCap: string): number {
    const match = marketCap.match(/([\d.]+)([A-Za-z]+)/);
    if (!match) return 0;

    const value = parseFloat(match[1]);
    const unit = match[2].toLowerCase();

    const multipliers: { [key: string]: number } = {
      'cr': 100,
      'l': 1000,
      'k': 1,
      'm': 1000,
      'b': 1000000
    };

    return value * (multipliers[unit] || 1);
  }

  /**
   * Update user profile based on trading behavior
   */
  async updateUserProfile(
    userId: string,
    recentTrades: Array<{
      symbol: string;
      profitLoss: number;
      holdingPeriod: number;
      sector: string;
    }>
  ): Promise<UserProfile> {
    // Calculate win rate
    const winningTrades = recentTrades.filter(t => t.profitLoss > 0).length;
    const winRate = recentTrades.length > 0 ? (winningTrades / recentTrades.length) * 100 : 50;

    // Determine preferred sectors
    const sectorCounts: { [key: string]: number } = {};
    recentTrades.forEach(trade => {
      sectorCounts[trade.sector] = (sectorCounts[trade.sector] || 0) + 1;
    });

    const preferredSectors = Object.entries(sectorCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([sector]) => sector);

    // Determine trading style based on average holding period
    const avgHoldingPeriod = recentTrades.length > 0
      ? recentTrades.reduce((sum, t) => sum + t.holdingPeriod, 0) / recentTrades.length
      : 30;

    let tradingStyle: 'day' | 'swing' | 'position' | 'investor';
    if (avgHoldingPeriod < 2) tradingStyle = 'day';
    else if (avgHoldingPeriod < 10) tradingStyle = 'swing';
    else if (avgHoldingPeriod < 30) tradingStyle = 'position';
    else tradingStyle = 'investor';

    // Determine risk tolerance based on win rate and volatility
    let riskTolerance: 'conservative' | 'moderate' | 'aggressive';
    if (winRate > 60) riskTolerance = 'aggressive';
    else if (winRate > 45) riskTolerance = 'moderate';
    else riskTolerance = 'conservative';

    return {
      userId,
      riskTolerance,
      investmentHorizon: tradingStyle === 'investor' ? 'long' : 'medium',
      preferredSectors,
      tradingStyle,
      averagePositionSize: 10000, // Default, should be calculated from actual data
      winRate,
      totalTrades: recentTrades.length
    };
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
    this.recommendationCache.clear();
  }
}

export default new RecommendationEngineService();
