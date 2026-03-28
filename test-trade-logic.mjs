import orderService from './backend/src/services/angel/order.service.js';
import angelService from './backend/src/services/angel/angel.service.js';
import dotenv from 'dotenv';
dotenv.config({ path: 'backend/.env' });

async function testTradeLogic() {
  try {
    console.log('Testing findOTMStrike...');
    const currentPrice = 24000; // Mock NIFTY price
    const direction = 'LONG';
    const strike = await orderService.findOTMStrike(direction, currentPrice);
    console.log('Found strike:', strike);
  } catch (error) {
    console.error('Test failed:', error);
  }
}

testTradeLogic();
