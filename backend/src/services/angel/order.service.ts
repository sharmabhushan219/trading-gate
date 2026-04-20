import dotenv from 'dotenv';
dotenv.config();
import axios from 'axios';
import angelService from './angel.service.js';
import publicIp from 'public-ip';

const BASE_URL = 'https://apiconnect.angelbroking.com';

const getHeaders = (token?: string, ip: string = '127.0.0.1') => ({
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'X-UserType': 'USER',
    'X-SourceID': 'WEB',
    'X-ClientLocalIP': '127.0.0.1',
    'X-ClientPublicIP': ip,
    'X-MACAddress': '00:00:00:00:00:00',
    'X-PrivateKey': process.env.ANGEL_API_KEY!,
    ...(token && { 'Authorization': `Bearer ${token}` })
});

export interface OrderParams {
    token: string;
    symbol: string;
    quantity: number;
    orderType: 'BUY' | 'SELL';
    orderMode?: 'MARKET' | 'LIMIT';
    limitPrice?: number;
}

export interface PlacedOrder {
    orderId: string;
    symbol: string;
    quantity: number;
    status: string;
}

class OrderService {
    private scripMasterCache: any[] | null = null;
    private lastCacheFetch: number = 0;
    private readonly CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

    async getScripMaster() {
        let scrips = this.scripMasterCache;
        const now = Date.now();

        if (!scrips || (now - this.lastCacheFetch) > this.CACHE_TTL) {
            console.log('fetching fresh scrip master...');
            const response = await axios.get(
                'https://margincalculator.angelbroking.com/OpenAPI_File/files/OpenAPIScripMaster.json'
            );
            this.scripMasterCache = response.data;
            this.lastCacheFetch = now;
            scrips = response.data;
        }

        if (!scrips || scrips.length === 0) {
            throw new Error('No scrip data available');
        }

        return scrips;
    }

    // TODO 1: implement findOTMStrike(direction, currentPrice)
    // - fetch scrip master
    // - find nearest expiry dynamically
    // - return first OTM CE for LONG, first OTM PE for SHORT
    async findOTMStrike(direction: 'LONG' | 'SHORT', currentPrice: number, expiry?: string) {
        try {
            if (!currentPrice || currentPrice <= 0) {
                throw new Error('Invalid current price');
            }

            let scrips = this.scripMasterCache;
            const now = Date.now();

            if (!scrips || (now - this.lastCacheFetch) > this.CACHE_TTL) {
                console.log('fetching fresh scrip master...');
                const response = await axios.get(
                    'https://margincalculator.angelbroking.com/OpenAPI_File/files/OpenAPIScripMaster.json'
                );
                this.scripMasterCache = response.data;
                this.lastCacheFetch = now;
                scrips = response.data;
            }

            if (!scrips || scrips.length === 0) {
                throw new Error('No scrip data available');
            }

            // Filter NIFTY options
            const niftyOptions = scrips.filter((s: any) =>
                s.name === 'NIFTY' && s.instrumenttype === 'OPTIDX'
            );

            if (niftyOptions.length === 0) {
                throw new Error('No NIFTY options found in scrip master');
            }

            // Find expiry (use provided or find nearest)
            let selectedExpiry = expiry
            if (!selectedExpiry) {
                const today = new Date()
                const expiries = [...new Set(niftyOptions.map((s: any) => s.expiry))] as string[]
                const nearestExpiry = expiries
                    .map(exp => ({
                        raw: exp,
                        date: new Date(exp.slice(0, 2) + ' ' + exp.slice(2, 5) + ' ' + exp.slice(5))
                    }))
                    .filter(e => e.date >= today)
                    .sort((a, b) => a.date.getTime() - b.date.getTime())[0]

                if (!nearestExpiry) {
                    throw new Error('No upcoming expiry found')
                }
                selectedExpiry = nearestExpiry.raw
            }

            // Map strikes
            const withStrike = niftyOptions
                .filter((s: any) => s.expiry === selectedExpiry)
                .map((s: any) => ({ ...s, strikePrice: parseFloat(s.strike) / 100 }));

            // Find first OTM
            if (direction === 'LONG') {
                const otmCE = withStrike
                    .filter((s: any) => s.symbol.endsWith('CE') && s.strikePrice > currentPrice)
                    .sort((a: any, b: any) => a.strikePrice - b.strikePrice)[0];

                if (!otmCE) {
                    throw new Error('No OTM CE strike found');
                }

                return { token: otmCE.token, symbol: otmCE.symbol, lotsize: parseInt(otmCE.lotsize) };
            } else {
                const otmPE = withStrike
                    .filter((s: any) => s.symbol.endsWith('PE') && s.strikePrice < currentPrice)
                    .sort((a: any, b: any) => b.strikePrice - a.strikePrice)[0];

                if (!otmPE) {
                    throw new Error('No OTM PE strike found');
                }

                return { token: otmPE.token, symbol: otmPE.symbol, lotsize: parseInt(otmPE.lotsize) };
            }
        } catch (error) {
            console.error('❌ Error finding OTM strike:', error);
            throw new Error(`Failed to find OTM strike: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    // TODO 2: implement placeOrder(params)
    // POST to /rest/secure/angelbroking/order/v1/placeOrder
    // body: {
    //   variety: 'NORMAL',
    //   tradingsymbol: params.symbol,
    //   symboltoken: params.token,
    //   transactiontype: params.orderType,
    //   exchange: 'NFO',
    //   ordertype: 'MARKET',
    //   producttype: 'CARRYFORWARD',
    //   duration: 'DAY',
    //   quantity: params.quantity.toString(),
    // }
    async placeOrder(params: OrderParams): Promise<PlacedOrder> {
        try {
            if (!angelService.getJwtToken()) {
                throw new Error('JWT token not available. Please login first.');
            }

            if (!params.token || !params.symbol || params.quantity <= 0) {
                throw new Error('Invalid order parameters');
            }
            if (params.orderMode === 'LIMIT' && (!params.limitPrice || params.limitPrice <= 0)) {
                throw new Error('Limit price is required for LIMIT orders');
            }

            let currentIp = '127.0.0.1';
            try {
                currentIp = await publicIp.v4();
            } catch (e) {
                console.warn('Could not detect public IP for order, using default');
            }

            const response = await axios.post(
                `${BASE_URL}/rest/secure/angelbroking/order/v1/placeOrder`,
                {
                    variety: 'NORMAL',
                    tradingsymbol: params.symbol,
                    symboltoken: params.token,
                    transactiontype: params.orderType,
                    exchange: 'NFO',
                    ordertype: params.orderMode ?? 'MARKET',
                    producttype: 'CARRYFORWARD',
                    duration: 'DAY',
                    quantity: params.quantity.toString(),
                    price: params.orderMode === 'LIMIT' ? params.limitPrice!.toFixed(2) : '0',
                    triggerprice: '0',
                },
                { headers: getHeaders(angelService.getJwtToken() ?? undefined, currentIp) }
            );
            
            console.log('Order response:', JSON.stringify(response.data, null, 2));
            const apiResponse = response.data;
            if (apiResponse.status !== true) {
                throw new Error(`API Error: ${apiResponse.message} (Code: ${apiResponse.errorcode})`);
            }

            const data = apiResponse.data;
            if (!data || !data.orderid) {
                throw new Error('Invalid response from API: no orderid received');
            }

            return {
                orderId: data.orderid,
                symbol: params.symbol,
                quantity: params.quantity,
                status: apiResponse.message,
            };
        } catch (error) {
            console.error('❌ Error placing order:', error);
            throw new Error(`Failed to place order: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
}

export default new OrderService();