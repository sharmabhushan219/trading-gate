import axios from 'axios';

interface MacroSeriesConfig {
  id: string;
  label: string;
  category: 'equity' | 'volatility' | 'rates' | 'fx' | 'commodity';
  indiaImpact: string;
  benchmark?: 'higher_is_risk' | 'lower_is_risk';
}

interface MacroPoint {
  date: string;
  value: number;
}

const SERIES: MacroSeriesConfig[] = [
  {
    id: 'SP500',
    label: 'S&P 500',
    category: 'equity',
    indiaImpact: 'US risk appetite often spills into foreign institutional flows toward India.',
  },
  {
    id: 'NASDAQCOM',
    label: 'Nasdaq Composite',
    category: 'equity',
    indiaImpact: 'Useful proxy for global growth and tech appetite, relevant for Indian IT sentiment.',
  },
  {
    id: 'DJIA',
    label: 'Dow Jones',
    category: 'equity',
    indiaImpact: 'Broad industrial tone helps read global cyclicals that can influence Indian capital-goods mood.',
  },
  {
    id: 'NIKKEI225',
    label: 'Nikkei 225',
    category: 'equity',
    indiaImpact: 'Asia risk tone matters for the open and for foreign risk budgets across the region.',
  },
  {
    id: 'VIXCLS',
    label: 'VIX',
    category: 'volatility',
    indiaImpact: 'A rising VIX usually means tighter risk appetite and higher drawdown sensitivity.',
    benchmark: 'higher_is_risk',
  },
  {
    id: 'DCOILBRENTEU',
    label: 'Brent Crude',
    category: 'commodity',
    indiaImpact: 'India is energy-import heavy, so rising crude can pressure inflation, margins, and the rupee.',
    benchmark: 'higher_is_risk',
  },
  {
    id: 'DEXINUS',
    label: 'USD/INR',
    category: 'fx',
    indiaImpact: 'A rising USD/INR helps exporters like IT/pharma but hurts importers and inflation-sensitive sectors.',
    benchmark: 'higher_is_risk',
  },
  {
    id: 'DTWEXBGS',
    label: 'US Dollar Index',
    category: 'fx',
    indiaImpact: 'A strong dollar can tighten global liquidity and weigh on emerging-market flows.',
    benchmark: 'higher_is_risk',
  },
  {
    id: 'DGS10',
    label: 'US 10Y Yield',
    category: 'rates',
    indiaImpact: 'Higher US yields compete with equity risk assets and can pressure expensive growth pockets.',
    benchmark: 'higher_is_risk',
  },
];

const round = (value: number, digits = 2) => Number(value.toFixed(digits));

const parseFredCsv = (csv: string): MacroPoint[] =>
  csv
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => {
      const [date, rawValue] = line.split(',');
      const value = Number(rawValue);
      return {
        date,
        value,
      };
    })
    .filter((point) => Number.isFinite(point.value));

const getSignalTone = (config: MacroSeriesConfig, current: number, previous: number) => {
  const delta = current - previous;
  const deltaPercent = previous !== 0 ? (delta / previous) * 100 : 0;

  if (config.id === 'VIXCLS') {
    return current >= 20 || deltaPercent > 10 ? 'RISK_OFF' : 'RISK_ON';
  }

  if (config.id === 'DCOILBRENTEU') {
    return deltaPercent >= 2 ? 'HEADWIND' : deltaPercent <= -2 ? 'TAILWIND' : 'NEUTRAL';
  }

  if (config.id === 'DEXINUS') {
    return deltaPercent >= 0.35 ? 'IMPORT_HEADWIND' : deltaPercent <= -0.35 ? 'DOMESTIC_TAILWIND' : 'NEUTRAL';
  }

  if (config.id === 'DGS10') {
    return current >= 4.5 ? 'HEADWIND' : current <= 3.75 ? 'TAILWIND' : 'NEUTRAL';
  }

  if (config.category === 'equity') {
    return deltaPercent >= 0.75 ? 'RISK_ON' : deltaPercent <= -0.75 ? 'RISK_OFF' : 'NEUTRAL';
  }

  if (config.id === 'DTWEXBGS') {
    return deltaPercent >= 0.5 ? 'HEADWIND' : deltaPercent <= -0.5 ? 'TAILWIND' : 'NEUTRAL';
  }

  return 'NEUTRAL';
};

class GlobalMacroService {
  private cache:
    | {
        timestamp: number;
        data: Awaited<ReturnType<GlobalMacroService['buildSnapshot']>>;
      }
    | null = null;

  private readonly cacheTtlMs = 15 * 60 * 1000;

  private async fetchSeries(seriesId: string) {
    const response = await axios.get<string>(
      `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${seriesId}`,
      {
        responseType: 'text',
        timeout: 10000,
      }
    );

    return parseFredCsv(response.data);
  }

  private async buildSnapshot() {
    const seriesList = await Promise.all(
      SERIES.map(async (series) => {
        const points = await this.fetchSeries(series.id);
        const latest = points[points.length - 1];
        const previous = points[points.length - 2] ?? latest;
        const change = latest.value - previous.value;
        const changePercent = previous.value !== 0 ? (change / previous.value) * 100 : 0;

        return {
          id: series.id,
          label: series.label,
          category: series.category,
          indiaImpact: series.indiaImpact,
          value: round(latest.value, 2),
          previousValue: round(previous.value, 2),
          change: round(change, 2),
          changePercent: round(changePercent, 2),
          asOf: latest.date,
          tone: getSignalTone(series, latest.value, previous.value),
        };
      })
    );

    const stressSignals = seriesList.filter((item) =>
      ['RISK_OFF', 'HEADWIND', 'IMPORT_HEADWIND'].includes(item.tone)
    ).length;
    const positiveSignals = seriesList.filter((item) =>
      ['RISK_ON', 'TAILWIND', 'DOMESTIC_TAILWIND'].includes(item.tone)
    ).length;

    const regime =
      stressSignals >= 4 ? 'DEFENSIVE' : positiveSignals >= 4 ? 'RISK_ON' : 'BALANCED';

    const implications = [
      seriesList.find((item) => item.id === 'DCOILBRENTEU')?.tone === 'HEADWIND'
        ? 'Watch aviation, paints, chemicals, and OMCs more carefully when Brent is surging.'
        : 'Crude is not flashing a major inflation shock right now.',
      seriesList.find((item) => item.id === 'DEXINUS')?.tone === 'IMPORT_HEADWIND'
        ? 'A softer rupee can help exporters like IT and pharma but raises imported-cost pressure.'
        : 'Rupee conditions are not aggressively hostile for domestic sectors.',
      seriesList.find((item) => item.id === 'VIXCLS')?.tone === 'RISK_OFF'
        ? 'Global volatility is elevated, so size new trades smaller and prefer liquid names.'
        : 'Volatility is contained enough to allow cleaner trend-following setups.',
      seriesList.find((item) => item.id === 'NASDAQCOM')?.tone === 'RISK_ON'
        ? 'US growth/tech appetite is constructive, which is supportive for Indian technology sentiment.'
        : 'Global growth leadership is not especially strong, so be more selective in expensive momentum names.',
    ];

    return {
      regime,
      lastUpdatedAt: new Date().toISOString(),
      signals: seriesList,
      implications,
    };
  }

  async getSnapshot() {
    if (this.cache && Date.now() - this.cache.timestamp < this.cacheTtlMs) {
      return this.cache.data;
    }

    const data = await this.buildSnapshot();
    this.cache = {
      timestamp: Date.now(),
      data,
    };
    return data;
  }
}

export default new GlobalMacroService();
