import dotenv from 'dotenv';
dotenv.config();
import axios from 'axios';
import speakeasy from 'speakeasy';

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

export const getHeaders = (token?: string) => ({
  'Content-Type': 'application/json',
  'Accept': 'application/json',
  'X-UserType': 'USER',
  'X-SourceID': 'WEB',
  'X-ClientLocalIP': '127.0.0.1',
  'X-ClientPublicIP': '127.0.0.1',
  'X-MACAddress': '00:00:00:00:00:00',
  'X-PrivateKey': process.env.ANGEL_API_KEY!,
  ...(token && { 'Authorization': `Bearer ${token}` })
});



class AngelService {
  private jwtToken: string | null = null;
  // In angel.service.ts
  getJwtToken(): string | null {
    return this.jwtToken;
  }

  // TODO 1: implement login()
  // - generate TOTP using speakeasy
  // - POST to /rest/auth/angelbroking/user/v1/loginByPassword
  // - save jwtToken to this.jwtToken
  async login(): Promise<void> {
    const totp = speakeasy.totp({
      secret: process.env.ANGEL_TOTP_SECRET!,
      encoding: 'base32'
    });

    
    // Login
    const loginResponse = await axios.post(
      'https://apiconnect.angelbroking.com/rest/auth/angelbroking/user/v1/loginByPassword',
      {
        clientcode: process.env.ANGEL_CLIENT_ID,
        password: process.env.ANGEL_PIN,
        totp: totp
      },
        { headers: getHeaders() }
    );
    
    this.jwtToken = loginResponse.data.data.jwtToken;
    console.log('✅ Login successfull');
  }

  // TODO 2: implement getCandles()
  // - POST to /rest/secure/angelbroking/historical/v1/getCandleData
  // - map raw array to Candle interface
  // - return Candle[]
  async getCandles(
    fromdate: string,
    todate: string,
    interval: string = 'FIFTEEN_MINUTE'
  ): Promise<Candle[]> {
     const response = await axios.post(
      'https://apiconnect.angelbroking.com/rest/secure/angelbroking/historical/v1/getCandleData',
      {
        exchange: 'NSE',
        symboltoken: '99926000',
        interval: interval,
        fromdate: fromdate,
        todate: todate
      },
      {
        headers: getHeaders(this.jwtToken!)
      }
    );
    if (!response.data.data) {
      console.warn('No candle data returned from AngelOne');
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
  }
  async getQuote(): Promise<number> {
  const response = await axios.post(
    `${BASE_URL}/rest/secure/angelbroking/market/v1/quote/`,
    {
      mode: 'LTP',
      exchangeTokens: {
        NSE: ['99926000'] // NIFTY 50
      }
    },
    { headers: getHeaders(this.jwtToken!) }
  );
  return response.data.data.fetched[0].ltp;
}
}


export default new AngelService();