import dotenv from 'dotenv';
dotenv.config();
import axios from 'axios';
import speakeasy from 'speakeasy';
import publicIp from 'public-ip';
import instrumentService from './instrument.service.js';

// Candle tuple from AngelOne API
type RawCandle = [string, number, number, number, number, number];

export interface Candle {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
const BASE_URL = 'https://apiconnect.angelbroking.com';
const NIFTY_TOKEN = '99926000';

export const getHeaders = (token?: string, ip: string = '127.0.0.1', apiKey?: string) => ({
  'Content-Type': 'application/json',
  'Accept': 'application/json',
  'X-UserType': 'USER',
  'X-SourceID': 'WEB',
  'X-ClientLocalIP': '127.0.0.1',
  'X-ClientPublicIP': ip,
  'X-MACAddress': '00:00:00:00:00:00',
  'X-PrivateKey': apiKey || process.env.ANGEL_API_KEY!,
  ...(token && { 'Authorization': `Bearer ${token}` })
});

class AngelService {
  private jwtTokens: Map<string, string> = new Map();
  private publicIp: string = '127.0.0.1';
  private lastApiCall: number = 0;
  private readonly API_DELAY = 1000; // 1 second delay between API calls

  // Rate limiting helper
  private async waitForRateLimit(): Promise<void> {
    const now = Date.now();
    const timeSinceLastCall = now - this.lastApiCall;
    
    if (timeSinceLastCall < this.API_DELAY) {
      const delay = this.API_DELAY - timeSinceLastCall;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
    
    this.lastApiCall = Date.now();
  }

  // Get JWT token for a specific user
  getJwtToken(userId: string): string | null {
    return this.jwtTokens.get(userId) || null;
  }

  // Set JWT token for a specific user
  setJwtToken(userId: string, token: string): void {
    this.jwtTokens.set(userId, token);
  }

  async refreshPublicIp() {
    try {
      this.publicIp = await publicIp.v4();
      console.log(`🌐 Bot is active. Public IP for whitelisting: ${this.publicIp}`);
    } catch (e) {
      console.warn('⚠️ Could not detect public IP, using fallback');
    }
  }

  // Login with user-specific credentials
  async login(userId: string, clientId: string, pin: string, totpSecret?: string, apiKey?: string): Promise<void> {
    await this.waitForRateLimit();
    await this.refreshPublicIp();

    const totp = totpSecret ? speakeasy.totp({
      secret: totpSecret,
      encoding: 'base32'
    }) : '';

    // Login
    const loginResponse = await axios.post(
      'https://apiconnect.angelbroking.com/rest/auth/angelbroking/user/v1/loginByPassword',
      {
        clientcode: clientId,
        password: pin,
        totp: totp
      },
      { headers: getHeaders(undefined, this.publicIp, apiKey) }
    );

    this.jwtTokens.set(userId, loginResponse.data.data.jwtToken);
    console.log(`✅ Login successful for user ${userId}`);
  }

  // TODO 2: implement getCandles()
  // - POST to /rest/secure/angelbroking/historical/v1/getCandleData
  // - map raw array to Candle interface
  // - return Candle[]
  async getCandles(
    userId: string,
    symbol: string,
    fromdate: string,
    todate: string,
    interval: string = 'FIFTEEN_MINUTE',
    apiKey?: string,
    exchange = 'NSE'
  ): Promise<Candle[]> {
    await this.waitForRateLimit();

    const resolvedInstrument = await instrumentService.resolveInstrument(symbol, exchange);
    if (!resolvedInstrument) {
      console.warn(`Unable to resolve instrument for candle request: ${symbol} (${exchange})`);
      return [];
    }

    try {
      const response = await axios.post(
        'https://apiconnect.angelbroking.com/rest/secure/angelbroking/historical/v1/getCandleData',
        {
          exchange: resolvedInstrument.exchange,
          symboltoken: resolvedInstrument.token,
          interval: interval,
          fromdate: fromdate,
          todate: todate
        },
        {
          headers: getHeaders(this.getJwtToken(userId)!, this.publicIp, apiKey)
        }
      );
      
      if (!response.data.data || response.data.data.length === 0) {
        console.warn('No candle data returned from AngelOne for symbol:', symbol);
        return [];
      }
      
      return response.data.data.map((raw: RawCandle): Candle => ({
        timestamp: raw[0],
        open: raw[1],
        high: raw[2],
        low: raw[3],
        close: raw[4],
        volume: raw[5],
      }));
    } catch (error: any) {
      if (error.response?.status === 400) {
        console.warn(`⚠️ Invalid candle data request for ${symbol} (400 error) - possibly invalid symbol or date range`);
      } else if (error.response?.status === 429) {
        console.warn(`⚠️ Rate limited for ${symbol} (429 error) - waiting before retry`);
      } else {
        console.error(`❌ Error fetching candle data for ${symbol}:`, error.response?.data || error.message);
      }
      
      // If API fails, return empty array to trigger fallback
      return [];
    }
  }
  async getQuote(userId: string, apiKey?: string): Promise<number> {
  const response = await axios.post(
    `${BASE_URL}/rest/secure/angelbroking/market/v1/quote/`,
    {
      mode: 'LTP',
      exchangeTokens: {
        NSE: [NIFTY_TOKEN]
      }
    },
    { headers: getHeaders(this.getJwtToken(userId)!, this.publicIp, apiKey) }
  );
  return response.data.data.fetched[0].ltp;
}
async getQuoteForSymbol(userId: string, token: string, exchange: string = 'NFO', apiKey?: string): Promise<number> {
    const response = await axios.post(
      `${BASE_URL}/rest/secure/angelbroking/market/v1/quote/`,
      {
        mode: 'LTP',
        exchangeTokens: {
          [exchange]: [token]
        }
      },
      { headers: getHeaders(this.getJwtToken(userId)!, this.publicIp, apiKey) }
    );
    if (!response.data.data.fetched || response.data.data.fetched.length === 0) {
      throw new Error(`Could not get quote for ${exchange}:${token}`);
    }
    return response.data.data.fetched[0].ltp;
  }

  async getOrderBook(userId: string, apiKey?: string): Promise<any[]> {
    await this.waitForRateLimit();
    const response = await axios.get(
      `${BASE_URL}/rest/secure/angelbroking/order/v1/getOrderBook`,
      { headers: getHeaders(this.getJwtToken(userId)!, this.publicIp, apiKey) }
    );
    
    if (!response.data.data) {
      return [];
    }
    
    return response.data.data;
  }

  async getTradeBook(userId: string, apiKey?: string): Promise<any[]> {
    await this.waitForRateLimit();
    const response = await axios.get(
      `${BASE_URL}/rest/secure/angelbroking/order/v1/getTradeBook`,
      { headers: getHeaders(this.getJwtToken(userId)!, this.publicIp, apiKey) }
    );
    
    if (!response.data || !response.data.data || !Array.isArray(response.data.data)) {
      return [];
    }
    
    return response.data.data;
  }

  async getPortfolioHoldings(userId: string, apiKey?: string): Promise<any[]> {
    await this.waitForRateLimit();
    const response = await axios.get(
      `${BASE_URL}/rest/secure/angelbroking/portfolio/v1/getHolding`,
      { headers: getHeaders(this.getJwtToken(userId)!, this.publicIp, apiKey) }
    );
    
    if (!response.data.data || response.data.data.length === 0) {
      console.warn('No portfolio holdings returned from AngelOne');
      return [];
    }
    
    return response.data.data;
  }

  async getPositions(userId: string, apiKey?: string): Promise<any[]> {
    await this.waitForRateLimit();
    const response = await axios.post(
      `${BASE_URL}/rest/secure/angelbroking/order/v1/getPositionBook`,
      {},
      { headers: getHeaders(this.getJwtToken(userId)!, this.publicIp, apiKey) }
    );
    
    if (!response.data.data || response.data.data.length === 0) {
      console.warn('No positions returned from AngelOne');
      return [];
    }
    
    return response.data.data;
  }
}


export default new AngelService();
