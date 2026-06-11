import sequelize from './database.js';
import { normalizeSymbol } from './symbol.js';

async function columnExists(table: string, column: string): Promise<boolean> {
  const [rows] = await sequelize.query(
    `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    { replacements: [table, column] }
  );
  return Number((rows as Array<{ cnt: number }>)[0]?.cnt ?? 0) > 0;
}

async function tableExists(table: string): Promise<boolean> {
  const [rows] = await sequelize.query(
    `SELECT COUNT(*) AS cnt FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    { replacements: [table] }
  );
  return Number((rows as Array<{ cnt: number }>)[0]?.cnt ?? 0) > 0;
}

async function normalizeSymbolsInTable(table: string): Promise<void> {
  if (!(await tableExists(table))) {
    return;
  }

  const [rows] = await sequelize.query(`SELECT id, symbol FROM \`${table}\``);
  for (const row of rows as Array<{ id: string; symbol: string }>) {
    const normalized = normalizeSymbol(row.symbol);
    if (normalized && normalized !== row.symbol) {
      await sequelize.query(`UPDATE \`${table}\` SET symbol = ? WHERE id = ?`, {
        replacements: [normalized, row.id],
      });
    }
  }
}

export async function runSchemaMigrations(): Promise<void> {
  const journalColumns = [
    { name: 'brokerOrderId', ddl: 'ADD COLUMN `brokerOrderId` VARCHAR(255) NULL' },
    { name: 'syncedFromBroker', ddl: 'ADD COLUMN `syncedFromBroker` TINYINT(1) NOT NULL DEFAULT 0' },
    { name: 'syncedAt', ddl: 'ADD COLUMN `syncedAt` DATETIME NULL' },
  ];

  if (await tableExists('journal_entries')) {
    for (const column of journalColumns) {
      if (!(await columnExists('journal_entries', column.name))) {
        await sequelize.query(`ALTER TABLE journal_entries ${column.ddl}`);
        console.log(`✅ Migrated journal_entries.${column.name}`);
      }
    }
  }

  await normalizeSymbolsInTable('portfolios');
  await normalizeSymbolsInTable('position_auto_sell_rules');
}
