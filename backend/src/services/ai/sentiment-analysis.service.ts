import axios from 'axios';

interface SentimentResult {
  sentiment: 'positive' | 'negative' | 'neutral';
  score: number;
  confidence: number;
  keywords: string[];
}

interface NewsItem {
  title: string;
  description: string;
  source: string;
  timestamp: string;
}

class SentimentAnalysisService {
  private sentimentCache: Map<string, SentimentResult> = new Map();
  private cacheExpiry: number = 5 * 60 * 1000; // 5 minutes

  /**
   * Analyze sentiment of news text using basic NLP techniques
   * In production, this would use a proper ML model or API
   */
  async analyzeSentiment(text: string): Promise<SentimentResult> {
    const cacheKey = this.hashText(text);
    const cached = this.sentimentCache.get(cacheKey);
    
    if (cached && Date.now() - this.hashText(text).length < this.cacheExpiry) {
      return cached;
    }

    // Basic sentiment analysis using keyword matching
    const positiveWords = [
      'growth', 'profit', 'gain', 'increase', 'rise', 'positive', 'strong',
      'bullish', 'rally', 'surge', 'breakout', 'momentum', 'expansion',
      'beat', 'exceed', 'upgrade', 'optimistic', 'outperform'
    ];

    const negativeWords = [
      'loss', 'decline', 'fall', 'decrease', 'negative', 'weak', 'bearish',
      'crash', 'drop', 'slump', 'recession', 'downgrade', 'pessimistic',
      'underperform', 'miss', 'concern', 'risk', 'warning', 'cut'
    ];

    const lowerText = text.toLowerCase();
    const words = lowerText.split(/\s+/);
    
    let positiveCount = 0;
    let negativeCount = 0;
    const matchedKeywords: string[] = [];

    words.forEach(word => {
      if (positiveWords.includes(word)) {
        positiveCount++;
        matchedKeywords.push(word);
      }
      if (negativeWords.includes(word)) {
        negativeCount++;
        matchedKeywords.push(word);
      }
    });

    const totalMatches = positiveCount + negativeCount;
    let sentiment: 'positive' | 'negative' | 'neutral';
    let score: number;
    let confidence: number;

    if (totalMatches === 0) {
      sentiment = 'neutral';
      score = 0;
      confidence = 0.3;
    } else if (positiveCount > negativeCount) {
      sentiment = 'positive';
      score = (positiveCount - negativeCount) / totalMatches;
      confidence = Math.min(0.9, 0.5 + (positiveCount / totalMatches) * 0.4);
    } else if (negativeCount > positiveCount) {
      sentiment = 'negative';
      score = (negativeCount - positiveCount) / totalMatches;
      confidence = Math.min(0.9, 0.5 + (negativeCount / totalMatches) * 0.4);
    } else {
      sentiment = 'neutral';
      score = 0;
      confidence = 0.5;
    }

    const result: SentimentResult = {
      sentiment,
      score: Math.abs(score),
      confidence,
      keywords: [...new Set(matchedKeywords)]
    };

    this.sentimentCache.set(cacheKey, result);
    return result;
  }

  /**
   * Analyze sentiment of multiple news items
   */
  async analyzeNewsBatch(newsItems: NewsItem[]): Promise<Map<string, SentimentResult>> {
    const results = new Map<string, SentimentResult>();
    
    for (const item of newsItems) {
      const text = `${item.title} ${item.description}`;
      const sentiment = await this.analyzeSentiment(text);
      results.set(item.title, sentiment);
    }
    
    return results;
  }

  /**
   * Get overall sentiment score for a symbol based on news
   */
  async getSymbolSentiment(symbol: string, newsItems: NewsItem[]): Promise<{
    overallSentiment: 'bullish' | 'bearish' | 'neutral';
    averageScore: number;
    positiveCount: number;
    negativeCount: number;
    neutralCount: number;
    recentTrend: 'improving' | 'declining' | 'stable';
  }> {
    const results = await this.analyzeNewsBatch(newsItems);
    
    let positiveCount = 0;
    let negativeCount = 0;
    let neutralCount = 0;
    let totalScore = 0;

    results.forEach((result) => {
      if (result.sentiment === 'positive') {
        positiveCount++;
        totalScore += result.score;
      } else if (result.sentiment === 'negative') {
        negativeCount++;
        totalScore -= result.score;
      } else {
        neutralCount++;
      }
    });

    const averageScore = results.size > 0 ? totalScore / results.size : 0;
    let overallSentiment: 'bullish' | 'bearish' | 'neutral';

    if (averageScore > 0.2) {
      overallSentiment = 'bullish';
    } else if (averageScore < -0.2) {
      overallSentiment = 'bearish';
    } else {
      overallSentiment = 'neutral';
    }

    // Analyze recent trend (last 5 news items)
    const recentNews = newsItems.slice(0, 5);
    let recentTrend: 'improving' | 'declining' | 'stable' = 'stable';
    
    if (recentNews.length >= 3) {
      const recentResults = recentNews.map(item => {
        const text = `${item.title} ${item.description}`;
        return this.analyzeSentiment(text);
      });
      
      const recentScores = await Promise.all(recentResults);
      const firstHalf = recentScores.slice(0, Math.floor(recentScores.length / 2));
      const secondHalf = recentScores.slice(Math.floor(recentScores.length / 2));
      
      const firstAvg = firstHalf.reduce((sum, r) => sum + r.score, 0) / firstHalf.length;
      const secondAvg = secondHalf.reduce((sum, r) => sum + r.score, 0) / secondHalf.length;
      
      if (secondAvg > firstAvg + 0.1) {
        recentTrend = 'improving';
      } else if (secondAvg < firstAvg - 0.1) {
        recentTrend = 'declining';
      }
    }

    return {
      overallSentiment,
      averageScore,
      positiveCount,
      negativeCount,
      neutralCount,
      recentTrend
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
      hash = hash & hash; // Convert to 32bit integer
    }
    return hash.toString(36);
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.sentimentCache.clear();
  }
}

export default new SentimentAnalysisService();
