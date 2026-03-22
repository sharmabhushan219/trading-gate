import speakeasy from 'speakeasy';
import axios from 'axios';
import dotenv from 'dotenv';
dotenv.config();

// Generate TOTP
const totp = speakeasy.totp({
  secret: process.env.ANGEL_TOTP_SECRET,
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
  {
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-UserType': 'USER',
      'X-SourceID': 'WEB',
      'X-ClientLocalIP': '127.0.0.1',
      'X-ClientPublicIP': '127.0.0.1',
      'X-MACAddress': '00:00:00:00:00:00',
      'X-PrivateKey': process.env.ANGEL_API_KEY
    }
  }
);

const jwtToken = loginResponse.data.data.jwtToken;
console.log('✅ Login successful, token:', jwtToken);

// Get NIFTY quote
const quoteResponse = await axios.post(
  'https://apiconnect.angelbroking.com/rest/secure/angelbroking/market/v1/quote/',
  {
    mode: 'FULL',
    exchangeTokens: {
      NSE: ['99926000']  // NIFTY 50 token
    }
  },
  {
    headers: {
      'Authorization': `Bearer ${jwtToken}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-UserType': 'USER',
      'X-SourceID': 'WEB',
      'X-ClientLocalIP': '127.0.0.1',
      'X-ClientPublicIP': '127.0.0.1',
      'X-MACAddress': '00:00:00:00:00:00',
      'X-PrivateKey': process.env.ANGEL_API_KEY
    }
  }
);

console.log('NIFTY Quote:', JSON.stringify(quoteResponse.data, null, 2));

// Get NIFTY 15min candles
const candleResponse = await axios.post(
  'https://apiconnect.angelbroking.com/rest/secure/angelbroking/historical/v1/getCandleData',
  {
    exchange: 'NSE',
    symboltoken: '99926000',
    interval: 'FIFTEEN_MINUTE',
    fromdate: '2026-03-19 09:15',
    todate: '2026-03-20 15:30'
  },
  {
    headers: {
      'Authorization': `Bearer ${jwtToken}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-UserType': 'USER',
      'X-SourceID': 'WEB',
      'X-ClientLocalIP': '127.0.0.1',
      'X-ClientPublicIP': '127.0.0.1',
      'X-MACAddress': '00:00:00:00:00:00',
      'X-PrivateKey': process.env.ANGEL_API_KEY
    }
  }
);

console.log('Candles:', JSON.stringify(candleResponse.data, null, 2));