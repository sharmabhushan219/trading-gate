import axios from 'axios';
import angelService from './angel.service.js';

const BASE_URL = 'https://apiconnect.angelbroking.com';

const getHeaders = (token?: string) => ({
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

export interface OrderParams {
    token: string;
    symbol: string;
    quantity: number;
    orderType: 'BUY' | 'SELL';
}

export interface PlacedOrder {
    orderId: string;
    symbol: string;
    quantity: number;
    status: string;
}

class OrderService {
    // TODO 1: implement findOTMStrike(direction, currentPrice)


    // - fetch scrip master
    // - find nearest expiry dynamically
    // - return first OTM CE for LONG, first OTM PE for SHORT


    async findOTMStrike(direction: 'LONG' | 'SHORT', currentPrice: number) {
        const response = await axios.get(
            'https://margincalculator.angelbroking.com/OpenAPI_File/files/OpenAPIScripMaster.json'
        );
        const scrips = response.data;

        // Filter NIFTY options
        const niftyOptions = scrips.filter((s: any) =>
            s.name === 'NIFTY' && s.instrumenttype === 'OPTIDX'
        );

        // Find nearest expiry
        const today = new Date();
        const expiries = [...new Set(niftyOptions.map((s: any) => s.expiry))] as string[];
        const nearestExpiry = expiries
            .map(exp => ({
                raw: exp,
                date: new Date(exp.slice(0, 2) + ' ' + exp.slice(2, 5) + ' ' + exp.slice(5))
            }))
            .filter(e => e.date >= today)
            .sort((a, b) => a.date.getTime() - b.date.getTime())[0];

        // Map strikes
        const withStrike = niftyOptions
            .filter((s: any) => s.expiry === nearestExpiry.raw)
            .map((s: any) => ({ ...s, strikePrice: parseFloat(s.strike) / 100 }));

        // Find first OTM
        if (direction === 'LONG') {
            const otmCE = withStrike
                .filter((s: any) => s.symbol.endsWith('CE') && s.strikePrice > currentPrice)
                .sort((a: any, b: any) => a.strikePrice - b.strikePrice)[0];
            return { token: otmCE.token, symbol: otmCE.symbol, lotsize: parseInt(otmCE.lotsize) };
        } else {
            const otmPE = withStrike
                .filter((s: any) => s.symbol.endsWith('PE') && s.strikePrice < currentPrice)
                .sort((a: any, b: any) => b.strikePrice - a.strikePrice)[0];
            return { token: otmPE.token, symbol: otmPE.symbol, lotsize: parseInt(otmPE.lotsize) };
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
        const response = await axios.post(
            `${BASE_URL}/rest/secure/angelbroking/order/v1/placeOrder`,
            {
                variety: 'NORMAL',
                tradingsymbol: params.symbol,
                symboltoken: params.token,
                transactiontype: params.orderType,
                exchange: 'NFO',
                ordertype: 'MARKET',
                producttype: 'CARRYFORWARD',
                duration: 'DAY',
                quantity: params.quantity.toString(),
            },
            { headers: getHeaders(angelService.getJwtToken() ?? undefined) }
        );
        const data = response.data.data;
        return {
            orderId: data.orderid,
            symbol: params.symbol,
            quantity: params.quantity,
            status: data.status,
        };
    }
}

export default new OrderService();