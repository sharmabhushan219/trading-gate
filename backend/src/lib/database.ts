import mysql from 'mysql2/promise';
import { Sequelize } from 'sequelize';
import { runSchemaMigrations } from './migrations.js';

const databaseUrl = process.env.DATABASE_URL;
const databaseName = process.env.DB_NAME ?? 'trade_gate';
const databaseHost = process.env.DB_HOST ?? '127.0.0.1';
const databasePort = Number(process.env.DB_PORT ?? 3306);
const databaseUser = process.env.DB_USER ?? 'root';
const databasePassword = process.env.DB_PASSWORD ?? '';
const useSsl = process.env.DB_SSL === 'true';
const rejectUnauthorized = process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false';
const ssl =
  useSsl
    ? {
        ssl: {
          rejectUnauthorized,
        },
      }
    : undefined;

const sequelize = databaseUrl
  ? new Sequelize(databaseUrl, {
      dialect: 'mysql',
      logging: false,
      dialectOptions: ssl,
    })
  : new Sequelize({
      dialect: 'mysql',
      host: databaseHost,
      port: databasePort,
      database: databaseName,
      username: databaseUser,
      password: databasePassword,
      logging: false,
      dialectOptions: ssl,
    });

async function ensureDatabaseExists() {
  if (databaseUrl) {
    return;
  }

  const connection = await mysql.createConnection({
    host: databaseHost,
    port: databasePort,
    user: databaseUser,
    password: databasePassword,
    ssl: useSsl
      ? {
          rejectUnauthorized,
        }
      : undefined,
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${databaseName.replace(/`/g, '``')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await connection.end();
  }
}

export async function connectDatabase() {
  await ensureDatabaseExists();
  await sequelize.authenticate();
  await import('../models/index.js');

  try {
    // Use alter: false for production to avoid UNIQUE constraint issues
    // This prevents automatic schema modifications that can fail with UNIQUE constraints
    await sequelize.sync({ alter: false });
  } catch (error: any) {
    // If tables don't exist, create them without forcing existing data
    if (error?.message?.includes?.('ER_NO_SUCH_TABLE')) {
      await sequelize.sync({ force: false, alter: false });
    } else {
      throw error;
    }
  }

  await runSchemaMigrations();
}

export default sequelize;
