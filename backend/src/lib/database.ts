import mysql from 'mysql2/promise';
import { Sequelize } from 'sequelize';

const databaseUrl = process.env.DATABASE_URL;
const databaseName = process.env.DB_NAME ?? 'trade_gate';
const databaseHost = process.env.DB_HOST ?? '127.0.0.1';
const databasePort = Number(process.env.DB_PORT ?? 3306);
const databaseUser = process.env.DB_USER ?? 'root';
const databasePassword = process.env.DB_PASSWORD ?? '';

const sequelize = databaseUrl
  ? new Sequelize(databaseUrl, {
      dialect: 'mysql',
      logging: false,
    })
  : new Sequelize({
      dialect: 'mysql',
      host: databaseHost,
      port: databasePort,
      database: databaseName,
      username: databaseUser,
      password: databasePassword,
      logging: false,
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
  await sequelize.sync();
}

export default sequelize;
