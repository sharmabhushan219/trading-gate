interface ScoutStock {
  symbol: string;
  name: string;
  exchange: 'NSE';
  index: 'NIFTY50' | 'NIFTY100' | 'NIFTY500';
  sector: string;
  price: number;
  changePercent: number;
  high52Week: number;
  marketCapBn: number;
  pe: number;
  roe: number;
  debtToEquity: number;
  salesGrowth: number;
  profitGrowth: number;
  dividendYield: number;
  momentumScore: number;
  fundamentalScore: number;
  valuationScore: number;
}

const BASE_STOCKS = [
  ['RELIANCE', 'Reliance Industries', 'NIFTY50', 'Energy & Retail', 2450, 17800],
  ['TCS', 'Tata Consultancy Services', 'NIFTY50', 'Information Technology', 3890, 14200],
  ['HDFCBANK', 'HDFC Bank', 'NIFTY50', 'Private Banks', 1650, 12800],
  ['INFY', 'Infosys', 'NIFTY50', 'Information Technology', 1425, 6200],
  ['ICICIBANK', 'ICICI Bank', 'NIFTY50', 'Private Banks', 1080, 7600],
  ['SBIN', 'State Bank of India', 'NIFTY50', 'PSU Banks', 780, 6900],
  ['BHARTIARTL', 'Bharti Airtel', 'NIFTY50', 'Telecom', 1350, 8100],
  ['ITC', 'ITC Limited', 'NIFTY50', 'FMCG', 450, 5600],
  ['LT', 'Larsen & Toubro', 'NIFTY50', 'Capital Goods', 3450, 4800],
  ['SUNPHARMA', 'Sun Pharmaceutical', 'NIFTY50', 'Pharma', 1680, 3900],
  ['BAJFINANCE', 'Bajaj Finance', 'NIFTY50', 'NBFC', 7200, 4600],
  ['TITAN', 'Titan Company', 'NIFTY50', 'Consumer', 3450, 3100],
  ['NTPC', 'NTPC Limited', 'NIFTY50', 'Utilities', 340, 3600],
  ['POWERGRID', 'Power Grid Corporation', 'NIFTY50', 'Utilities', 280, 2700],
  ['MARUTI', 'Maruti Suzuki', 'NIFTY50', 'Automobiles', 12500, 4100],
  ['ULTRACEMCO', 'UltraTech Cement', 'NIFTY50', 'Cement', 10250, 3000],
  ['CIPLA', 'Cipla', 'NIFTY50', 'Pharma', 1450, 1900],
  ['DRREDDY', 'Dr Reddy Labs', 'NIFTY50', 'Pharma', 6780, 1200],
  ['TATAMOTORS', 'Tata Motors', 'NIFTY50', 'Automobiles', 920, 3400],
  ['ONGC', 'Oil and Natural Gas Corp', 'NIFTY50', 'Energy', 180, 3500],
  ['HINDALCO', 'Hindalco Industries', 'NIFTY100', 'Metals', 580, 1250],
  ['JSWSTEEL', 'JSW Steel', 'NIFTY100', 'Metals', 920, 2250],
  ['GAIL', 'GAIL India', 'NIFTY100', 'Gas Utilities', 220, 1450],
  ['DABUR', 'Dabur India', 'NIFTY100', 'FMCG', 580, 1100],
  ['EICHERMOT', 'Eicher Motors', 'NIFTY100', 'Automobiles', 4120, 1120],
  ['LUPIN', 'Lupin', 'NIFTY100', 'Pharma', 1250, 760],
  ['TRENT', 'Trent', 'NIFTY100', 'Retail', 5800, 2100],
  ['VOLTAS', 'Voltas', 'NIFTY100', 'Consumer Durables', 980, 410],
  ['NAUKRI', 'Info Edge', 'NIFTY500', 'Internet', 5800, 720],
  ['MUTHOOTFIN', 'Muthoot Finance', 'NIFTY500', 'NBFC', 1250, 620],
  ['PEL', 'Piramal Enterprises', 'NIFTY500', 'Financials', 380, 510],
  ['RELAXO', 'Relaxo Footwears', 'NIFTY500', 'Consumer', 890, 220],
] as const;

const round = (value: number) => Number(value.toFixed(2));

const hashSeed = (symbol: string) =>
  Array.from(symbol).reduce((sum, char, index) => sum + char.charCodeAt(0) * (index + 1), 0);

const between = (seed: number, min: number, max: number) => {
  const normalized = Math.abs(Math.sin(seed)) % 1;
  return min + normalized * (max - min);
};

class MarketScoutService {
  private cache:
    | {
        timestamp: number;
        universe: ScoutStock[];
      }
    | null = null;

  private readonly ttlMs = 30 * 60 * 1000;

  private generateUniverse() {
    return BASE_STOCKS.map(([symbol, name, index, sector, price, marketCapBn]) => {
      const seed = hashSeed(symbol);
      const pe = between(seed * 1.13, 8, 34);
      const roe = between(seed * 1.71, 11, 29);
      const debtToEquity = between(seed * 0.43, 0.02, 1.15);
      const salesGrowth = between(seed * 0.83, 4, 28);
      const profitGrowth = between(seed * 0.97, 5, 32);
      const dividendYield = between(seed * 1.23, 0.2, 3.6);
      const changePercent = between(seed * 1.37, -2.8, 5.9);
      const high52Week = price * (1 + between(seed * 0.57, 0.02, 0.24));
      const valuationScore = 100 - (pe * 1.8 + debtToEquity * 16) + dividendYield * 3;
      const fundamentalScore =
        roe * 2.3 + salesGrowth * 1.2 + profitGrowth * 1.4 - debtToEquity * 18 - pe * 0.65;
      const momentumScore =
        changePercent * 10 +
        ((price / high52Week) * 100 - 85) * 3 +
        profitGrowth * 0.35 +
        salesGrowth * 0.22;

      return {
        symbol,
        name,
        exchange: 'NSE' as const,
        index,
        sector,
        price,
        changePercent: round(changePercent),
        high52Week: round(high52Week),
        marketCapBn,
        pe: round(pe),
        roe: round(roe),
        debtToEquity: round(debtToEquity),
        salesGrowth: round(salesGrowth),
        profitGrowth: round(profitGrowth),
        dividendYield: round(dividendYield),
        momentumScore: round(momentumScore),
        fundamentalScore: round(fundamentalScore),
        valuationScore: round(valuationScore),
      };
    });
  }

  async getUniverse() {
    if (this.cache && Date.now() - this.cache.timestamp < this.ttlMs) {
      return this.cache.universe;
    }

    const universe = this.generateUniverse();
    this.cache = {
      timestamp: Date.now(),
      universe,
    };
    return universe;
  }

  async getScoutSummary() {
    const universe = await this.getUniverse();

    const bestFundamentals = universe
      .slice()
      .sort((a, b) => b.fundamentalScore - a.fundamentalScore)
      .slice(0, 8);

    const bestMomentum = universe
      .slice()
      .sort((a, b) => b.momentumScore - a.momentumScore)
      .slice(0, 8);

    const bestPeOver500Bn = universe
      .filter((stock) => stock.marketCapBn >= 500)
      .sort((a, b) => {
        const aScore = a.pe - a.roe * 0.18 - a.salesGrowth * 0.1;
        const bScore = b.pe - b.roe * 0.18 - b.salesGrowth * 0.1;
        return aScore - bScore;
      })
      .slice(0, 8);

    const notes = [
      'Fundamental picks favor higher ROE, better growth, manageable leverage, and not-overheated valuations.',
      'Momentum picks favor positive price expansion, proximity to the 52-week high, and supportive earnings growth.',
      'Low-PE large-cap picks focus on valuation comfort within companies above roughly Rs 500 bn market cap.',
    ];

    return {
      generatedAt: new Date().toISOString(),
      notes,
      categories: {
        bestFundamentals,
        bestMomentum,
        bestPeOver500Bn,
      },
    };
  }
}

export default new MarketScoutService();
