interface PortfolioHolding {
  symbol: string;
  quantity: number;
  avgPrice: number;
  currentPrice: number;
  investment: number;
  currentValue: number;
  pnl: number;
  pnlPercent: number;
}

interface RiskAssessment {
  overallRisk: 'low' | 'medium' | 'high' | 'extreme';
  riskScore: number;
  portfolioMetrics: {
    diversificationScore: number;
    concentrationRisk: number;
    volatilityRisk: number;
    liquidityRisk: number;
    marketRisk: number;
  };
  recommendations: string[];
  stopLossLevels: Map<string, number>;
  positionSizeRecommendations: Map<string, number>;
}

interface MarketData {
  symbol: string;
  price: number;
  volatility: number;
  beta: number;
  volume: number;
  sector: string;
}

class RiskAssessmentService {
  private riskCache: Map<string, RiskAssessment> = new Map();
  private cacheExpiry: number = 30 * 60 * 1000; // 30 minutes

  /**
   * Calculate portfolio risk assessment
   */
  async assessPortfolioRisk(
    holdings: PortfolioHolding[],
    marketData: Map<string, MarketData>,
    userRiskTolerance: 'conservative' | 'moderate' | 'aggressive' = 'moderate'
  ): Promise<RiskAssessment> {
    const cacheKey = this.generateCacheKey(holdings);
    const cached = this.riskCache.get(cacheKey);
    
    if (cached && Date.now() - this.hashText(cacheKey).length < this.cacheExpiry) {
      return cached;
    }

    if (holdings.length === 0) {
      return this.getEmptyRiskAssessment();
    }

    // Calculate various risk metrics
    const diversificationScore = this.calculateDiversificationScore(holdings, marketData);
    const concentrationRisk = this.calculateConcentrationRisk(holdings);
    const volatilityRisk = this.calculateVolatilityRisk(holdings, marketData);
    const liquidityRisk = this.calculateLiquidityRisk(holdings, marketData);
    const marketRisk = this.calculateMarketRisk(holdings, marketData);

    // Calculate overall risk score (0-100)
    const riskScore = this.calculateOverallRiskScore(
      diversificationScore,
      concentrationRisk,
      volatilityRisk,
      liquidityRisk,
      marketRisk,
      userRiskTolerance
    );

    // Determine overall risk level
    const overallRisk = this.determineRiskLevel(riskScore);

    // Generate recommendations
    const recommendations = this.generateRiskRecommendations(
      overallRisk,
      diversificationScore,
      concentrationRisk,
      volatilityRisk,
      liquidityRisk,
      marketRisk,
      userRiskTolerance
    );

    // Calculate stop loss levels
    const stopLossLevels = this.calculateStopLossLevels(holdings, marketData);

    // Calculate position size recommendations
    const positionSizeRecommendations = this.calculatePositionSizeRecommendations(
      holdings,
      marketData,
      riskScore,
      userRiskTolerance
    );

    const assessment: RiskAssessment = {
      overallRisk,
      riskScore,
      portfolioMetrics: {
        diversificationScore,
        concentrationRisk,
        volatilityRisk,
        liquidityRisk,
        marketRisk
      },
      recommendations,
      stopLossLevels,
      positionSizeRecommendations
    };

    this.riskCache.set(cacheKey, assessment);
    return assessment;
  }

  /**
   * Assess risk for a single position
   */
  async assessPositionRisk(
    holding: PortfolioHolding,
    marketData: MarketData,
    userRiskTolerance: 'conservative' | 'moderate' | 'aggressive' = 'moderate'
  ): Promise<{
    riskLevel: 'low' | 'medium' | 'high' | 'extreme';
    riskScore: number;
    recommendedStopLoss: number;
    recommendedPositionSize: number;
    riskFactors: string[];
  }> {
    const { currentPrice, avgPrice, pnlPercent } = holding;
    const { volatility, beta, volume } = marketData;

    let riskScore = 50; // Base risk score

    // Volatility impact
    riskScore += volatility * 100;

    // Beta impact (higher beta = higher risk)
    riskScore += Math.abs(beta - 1) * 20;

    // P&L impact (large losses increase risk)
    if (pnlPercent < -10) riskScore += 20;
    else if (pnlPercent < -5) riskScore += 10;

    // Volume impact (low volume = higher risk)
    if (volume < 1000000) riskScore += 15;

    // Price distance from average
    const priceDeviation = Math.abs(currentPrice - avgPrice) / avgPrice;
    riskScore += priceDeviation * 30;

    // Normalize risk score to 0-100
    riskScore = Math.min(100, Math.max(0, riskScore));

    // Adjust based on user risk tolerance
    const toleranceAdjustment = {
      conservative: 20,
      moderate: 0,
      aggressive: -15
    };
    riskScore += toleranceAdjustment[userRiskTolerance];

    const riskLevel = this.determineRiskLevel(riskScore);
    const recommendedStopLoss = this.calculatePositionStopLoss(holding, marketData);
    const recommendedPositionSize = this.calculatePositionSize(holding, marketData, riskScore, userRiskTolerance);

    const riskFactors: string[] = [];
    if (volatility > 0.03) riskFactors.push('High volatility');
    if (Math.abs(beta - 1) > 0.5) riskFactors.push('High beta');
    if (pnlPercent < -10) riskFactors.push('Significant unrealized loss');
    if (volume < 1000000) riskFactors.push('Low liquidity');
    if (priceDeviation > 0.1) riskFactors.push('High price deviation');

    return {
      riskLevel,
      riskScore: Math.min(100, Math.max(0, riskScore)),
      recommendedStopLoss,
      recommendedPositionSize,
      riskFactors
    };
  }

  /**
   * Calculate Value at Risk (VaR) for portfolio
   */
  async calculateVaR(
    holdings: PortfolioHolding[],
    marketData: Map<string, MarketData>,
    confidenceLevel: number = 0.95,
    timeHorizon: number = 1 // days
  ): Promise<{
    varAmount: number;
    varPercent: number;
    expectedShortfall: number;
  }> {
    const totalValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);
    
    if (totalValue === 0) {
      return { varAmount: 0, varPercent: 0, expectedShortfall: 0 };
    }

    // Calculate portfolio volatility
    let portfolioVolatility = 0;
    holdings.forEach(holding => {
      const data = marketData.get(holding.symbol);
      if (data) {
        const weight = holding.currentValue / totalValue;
        portfolioVolatility += weight * data.volatility;
      }
    });

    // Calculate VaR using parametric method
    const zScore = this.getZScore(confidenceLevel);
    const varPercent = zScore * portfolioVolatility * Math.sqrt(timeHorizon);
    const varAmount = totalValue * varPercent;

    // Calculate Expected Shortfall (ES)
    const expectedShortfall = varAmount * 1.2; // Simplified ES calculation

    return {
      varAmount: Number(varAmount.toFixed(2)),
      varPercent: Number((varPercent * 100).toFixed(2)),
      expectedShortfall: Number(expectedShortfall.toFixed(2))
    };
  }

  /**
   * Calculate diversification score (0-100, higher is better)
   */
  private calculateDiversificationScore(
    holdings: PortfolioHolding[],
    marketData: Map<string, MarketData>
  ): number {
    if (holdings.length === 0) return 0;

    const sectors = new Set<string>();
    holdings.forEach(holding => {
      const data = marketData.get(holding.symbol);
      if (data) sectors.add(data.sector);
    });

    // Sector diversification
    const sectorScore = Math.min(100, (sectors.size / holdings.length) * 100);

    // Position size diversification (Herfindahl index)
    const totalValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);
    const herfindahl = holdings.reduce((sum, h) => {
      const weight = h.currentValue / totalValue;
      return sum + weight * weight;
    }, 0);

    const concentrationScore = (1 - herfindahl) * 100;

    return (sectorScore + concentrationScore) / 2;
  }

  /**
   * Calculate concentration risk (0-100, higher is worse)
   */
  private calculateConcentrationRisk(holdings: PortfolioHolding[]): number {
    if (holdings.length === 0) return 0;

    const totalValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);
    const maxPosition = Math.max(...holdings.map(h => h.currentValue));
    const concentrationRatio = maxPosition / totalValue;

    // Risk increases if any position is > 20% of portfolio
    return Math.min(100, concentrationRatio * 250);
  }

  /**
   * Calculate volatility risk (0-100, higher is worse)
   */
  private calculateVolatilityRisk(
    holdings: PortfolioHolding[],
    marketData: Map<string, MarketData>
  ): number {
    if (holdings.length === 0) return 0;

    let totalVolatility = 0;
    let count = 0;

    holdings.forEach(holding => {
      const data = marketData.get(holding.symbol);
      if (data) {
        totalVolatility += data.volatility;
        count++;
      }
    });

    if (count === 0) return 50;

    const avgVolatility = totalVolatility / count;
    return Math.min(100, avgVolatility * 2000); // Scale to 0-100
  }

  /**
   * Calculate liquidity risk (0-100, higher is worse)
   */
  private calculateLiquidityRisk(
    holdings: PortfolioHolding[],
    marketData: Map<string, MarketData>
  ): number {
    if (holdings.length === 0) return 0;

    let totalLiquidityRisk = 0;
    let count = 0;

    holdings.forEach(holding => {
      const data = marketData.get(holding.symbol);
      if (data) {
        // Higher risk for low volume stocks
        const liquidityRisk = data.volume < 1000000 ? 80 : 
                           data.volume < 5000000 ? 50 : 20;
        totalLiquidityRisk += liquidityRisk;
        count++;
      }
    });

    return count > 0 ? totalLiquidityRisk / count : 50;
  }

  /**
   * Calculate market risk (0-100, higher is worse)
   */
  private calculateMarketRisk(
    holdings: PortfolioHolding[],
    marketData: Map<string, MarketData>
  ): number {
    if (holdings.length === 0) return 0;

    let totalBeta = 0;
    let count = 0;

    holdings.forEach(holding => {
      const data = marketData.get(holding.symbol);
      if (data) {
        totalBeta += Math.abs(data.beta - 1); // Deviation from market
        count++;
      }
    });

    if (count === 0) return 50;

    const avgBetaDeviation = totalBeta / count;
    return Math.min(100, avgBetaDeviation * 50);
  }

  /**
   * Calculate overall risk score
   */
  private calculateOverallRiskScore(
    diversificationScore: number,
    concentrationRisk: number,
    volatilityRisk: number,
    liquidityRisk: number,
    marketRisk: number,
    userRiskTolerance: 'conservative' | 'moderate' | 'aggressive'
  ): number {
    // Weighted average of risk factors
    const riskScore = (
      (100 - diversificationScore) * 0.25 + // Poor diversification increases risk
      concentrationRisk * 0.25 +
      volatilityRisk * 0.2 +
      liquidityRisk * 0.15 +
      marketRisk * 0.15
    );

    // Adjust based on user risk tolerance
    const toleranceMultiplier = {
      conservative: 1.3,
      moderate: 1.0,
      aggressive: 0.7
    };

    return Math.min(100, riskScore * toleranceMultiplier[userRiskTolerance]);
  }

  /**
   * Determine risk level from score
   */
  private determineRiskLevel(score: number): 'low' | 'medium' | 'high' | 'extreme' {
    if (score < 25) return 'low';
    if (score < 50) return 'medium';
    if (score < 75) return 'high';
    return 'extreme';
  }

  /**
   * Generate risk recommendations
   */
  private generateRiskRecommendations(
    overallRisk: string,
    diversificationScore: number,
    concentrationRisk: number,
    volatilityRisk: number,
    liquidityRisk: number,
    marketRisk: number,
    userRiskTolerance: string
  ): string[] {
    const recommendations: string[] = [];

    if (overallRisk === 'extreme') {
      recommendations.push('URGENT: Portfolio risk is extremely high. Consider reducing positions.');
    }

    if (diversificationScore < 50) {
      recommendations.push('Improve diversification by adding stocks from different sectors.');
    }

    if (concentrationRisk > 60) {
      recommendations.push('Reduce concentration by rebalancing large positions.');
    }

    if (volatilityRisk > 60) {
      recommendations.push('Consider reducing exposure to high-volatility stocks.');
    }

    if (liquidityRisk > 60) {
      recommendations.push('Be cautious with low-liquidity positions; they may be hard to exit.');
    }

    if (marketRisk > 60) {
      recommendations.push('Consider hedging strategies to reduce market risk exposure.');
    }

    if (userRiskTolerance === 'conservative' && overallRisk !== 'low') {
      recommendations.push('Your risk tolerance is conservative. Consider safer investments.');
    }

    if (recommendations.length === 0) {
      recommendations.push('Portfolio risk is within acceptable limits.');
    }

    return recommendations;
  }

  /**
   * Calculate stop loss levels for all positions
   */
  private calculateStopLossLevels(
    holdings: PortfolioHolding[],
    marketData: Map<string, MarketData>
  ): Map<string, number> {
    const stopLossLevels = new Map<string, number>();

    holdings.forEach(holding => {
      const data = marketData.get(holding.symbol);
      if (data) {
        const stopLoss = this.calculatePositionStopLoss(holding, data);
        stopLossLevels.set(holding.symbol, stopLoss);
      }
    });

    return stopLossLevels;
  }

  /**
   * Calculate stop loss for a single position
   */
  private calculatePositionStopLoss(
    holding: PortfolioHolding,
    marketData: MarketData
  ): number {
    const { currentPrice, avgPrice } = holding;
    const { volatility } = marketData;

    // Dynamic stop loss based on volatility
    const stopLossPercent = 0.02 + (volatility * 2); // Base 2% + volatility adjustment
    const stopLoss = currentPrice * (1 - Math.min(0.15, stopLossPercent));

    // Ensure stop loss is below average price for losing positions
    if (avgPrice > currentPrice) {
      return Math.min(stopLoss, avgPrice * 0.95);
    }

    return stopLoss;
  }

  /**
   * Calculate position size recommendations
   */
  private calculatePositionSizeRecommendations(
    holdings: PortfolioHolding[],
    marketData: Map<string, MarketData>,
    riskScore: number,
    userRiskTolerance: 'conservative' | 'moderate' | 'aggressive'
  ): Map<string, number> {
    const recommendations = new Map<string, number>();

    holdings.forEach(holding => {
      const data = marketData.get(holding.symbol);
      if (data) {
        const recommendedSize = this.calculatePositionSize(
          holding,
          data,
          riskScore,
          userRiskTolerance
        );
        recommendations.set(holding.symbol, recommendedSize);
      }
    });

    return recommendations;
  }

  /**
   * Calculate recommended position size
   */
  private calculatePositionSize(
    holding: PortfolioHolding,
    marketData: MarketData,
    riskScore: number,
    userRiskTolerance: 'conservative' | 'moderate' | 'aggressive'
  ): number {
    const currentValue = holding.currentValue;
    const { volatility } = marketData;

    // Risk-based position sizing
    const riskMultiplier = {
      conservative: 0.5,
      moderate: 1.0,
      aggressive: 1.5
    };

    const volatilityAdjustment = Math.max(0.5, 1 - volatility * 10);
    const riskAdjustment = Math.max(0.5, 1 - riskScore / 100);

    const recommendedSize = currentValue * 
      riskMultiplier[userRiskTolerance] * 
      volatilityAdjustment * 
      riskAdjustment;

    return Number(recommendedSize.toFixed(2));
  }

  /**
   * Get Z-score for confidence level
   */
  private getZScore(confidenceLevel: number): number {
    const zScores: { [key: number]: number } = {
      0.90: 1.28,
      0.95: 1.645,
      0.99: 2.33
    };
    return zScores[confidenceLevel] || 1.645;
  }

  /**
   * Get empty risk assessment
   */
  private getEmptyRiskAssessment(): RiskAssessment {
    return {
      overallRisk: 'low',
      riskScore: 0,
      portfolioMetrics: {
        diversificationScore: 100,
        concentrationRisk: 0,
        volatilityRisk: 0,
        liquidityRisk: 0,
        marketRisk: 0
      },
      recommendations: ['No holdings to assess risk'],
      stopLossLevels: new Map(),
      positionSizeRecommendations: new Map()
    };
  }

  /**
   * Generate cache key
   */
  private generateCacheKey(holdings: PortfolioHolding[]): string {
    return holdings.map(h => `${h.symbol}-${h.quantity}-${h.currentPrice}`).join('|');
  }

  /**
   * Simple hash function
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
    this.riskCache.clear();
  }
}

export default new RiskAssessmentService();
