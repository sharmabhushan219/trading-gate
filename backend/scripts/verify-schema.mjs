import dotenv from 'dotenv';
dotenv.config();

const { connectDatabase } = await import('../build/backend/lib/database.js');
const { default: sequelize } = await import('../build/backend/lib/database.js');
const { normalizeSymbol, symbolsMatch } = await import('../build/backend/lib/symbol.js');

await connectDatabase();

const [cols] = await sequelize.query(
  `SELECT COLUMN_NAME FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'journal_entries'
   AND COLUMN_NAME IN ('brokerOrderId','syncedFromBroker','syncedAt')`
);
console.log('journal_entries migrated columns:', cols.map((row) => row.COLUMN_NAME).join(', '));

const [tables] = await sequelize.query(
  `SELECT TABLE_NAME FROM information_schema.TABLES
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'position_auto_sell_rules'`
);
console.log('position_auto_sell_rules exists:', tables.length > 0);

console.log('normalizeSymbol(BALAMINES-EQ):', normalizeSymbol('BALAMINES-EQ'));
console.log('symbolsMatch test:', symbolsMatch('BALAMINES-EQ', 'BALAMINES'));

await sequelize.close();
console.log('Schema verification complete.');
