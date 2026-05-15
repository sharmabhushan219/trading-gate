import axios from 'axios';

export interface ResolvedInstrument {
  token: string;
  symbol: string;
  exchange: string;
  name: string;
}

interface ScripMasterRow {
  token?: string;
  symbol?: string;
  name?: string;
  exch_seg?: string;
  instrumenttype?: string;
}

class InstrumentService {
  private scripMasterCache: ScripMasterRow[] | null = null;
  private lastCacheFetch = 0;
  private readonly cacheTtlMs = 24 * 60 * 60 * 1000;

  private normaliseSymbol(value: string) {
    return value.trim().toUpperCase().replace(/\s+/g, '');
  }

  private buildCandidates(symbol: string) {
    const normalized = this.normaliseSymbol(symbol);
    const withoutSeries = normalized.replace(/-(EQ|BE|BL|BZ|SM|ST)$/i, '');

    return Array.from(
      new Set([
        normalized,
        withoutSeries,
        `${withoutSeries}-EQ`,
        `${withoutSeries}-BE`,
      ])
    );
  }

  async getScripMaster() {
    const now = Date.now();

    if (!this.scripMasterCache || now - this.lastCacheFetch > this.cacheTtlMs) {
      const response = await axios.get<ScripMasterRow[]>(
        'https://margincalculator.angelbroking.com/OpenAPI_File/files/OpenAPIScripMaster.json'
      );
      this.scripMasterCache = response.data;
      this.lastCacheFetch = now;
    }

    return this.scripMasterCache ?? [];
  }

  async resolveInstrument(symbol: string, preferredExchange = 'NSE'): Promise<ResolvedInstrument | null> {
    const scrips = await this.getScripMaster();
    const candidates = this.buildCandidates(symbol);

    const preferred = scrips.find((row) => {
      const rowSymbol = this.normaliseSymbol(row.symbol ?? '');
      return (
        row.exch_seg === preferredExchange &&
        row.instrumenttype === 'AMXEQ' &&
        candidates.includes(rowSymbol)
      );
    });

    const fallback = preferred
      ?? scrips.find((row) => {
        const rowSymbol = this.normaliseSymbol(row.symbol ?? '');
        return row.exch_seg === preferredExchange && candidates.includes(rowSymbol);
      })
      ?? scrips.find((row) => {
        const rowSymbol = this.normaliseSymbol(row.symbol ?? '');
        return candidates.includes(rowSymbol);
      });

    if (!fallback?.token || !fallback.symbol) {
      return null;
    }

    return {
      token: fallback.token,
      symbol: fallback.symbol,
      exchange: fallback.exch_seg ?? preferredExchange,
      name: fallback.name ?? fallback.symbol,
    };
  }
}

export default new InstrumentService();
