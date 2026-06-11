import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import sequelize from '../lib/database.js';

export type JournalSellReason =
  | 'AUTO_CLOSE_BELOW_YESTERDAY_LOW'
  | 'MANUAL_SELL'
  | 'RISK_EXIT'
  | 'TARGET_EXIT';

export type JournalSellSource = 'AUTO' | 'MANUAL';

export class JournalEntryModel extends Model<
  InferAttributes<JournalEntryModel>,
  InferCreationAttributes<JournalEntryModel>
> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare symbol: string;
  declare name: string;
  declare exchange: string;
  declare productType: string;
  declare quantity: number;
  declare averagePrice: number;
  declare exitPrice: number;
  declare investedAmount: number;
  declare realisedAmount: number;
  declare realisedPnL: number;
  declare realisedPnLPercent: number;
  declare reason: JournalSellReason;
  declare source: JournalSellSource;
  declare orderId: CreationOptional<string | null>;
  declare notes: CreationOptional<string | null>;
  declare yesterdayLow: CreationOptional<number | null>;
  declare closePrice: CreationOptional<number | null>;
  declare brokerOrderId: CreationOptional<string | null>;
  declare syncedFromBroker: CreationOptional<boolean>;
  declare syncedAt: CreationOptional<Date | null>;
  declare soldAt: Date;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

JournalEntryModel.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    symbol: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    exchange: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'NSE',
    },
    productType: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'DELIVERY',
    },
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    averagePrice: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    exitPrice: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    investedAmount: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    realisedAmount: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    realisedPnL: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    realisedPnLPercent: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    reason: {
      type: DataTypes.ENUM(
        'AUTO_CLOSE_BELOW_YESTERDAY_LOW',
        'MANUAL_SELL',
        'RISK_EXIT',
        'TARGET_EXIT'
      ),
      allowNull: false,
    },
    source: {
      type: DataTypes.ENUM('AUTO', 'MANUAL'),
      allowNull: false,
    },
    orderId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    yesterdayLow: {
      type: DataTypes.DOUBLE,
      allowNull: true,
    },
    closePrice: {
      type: DataTypes.DOUBLE,
      allowNull: true,
    },
    brokerOrderId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    syncedFromBroker: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    syncedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    soldAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'JournalEntry',
    tableName: 'journal_entries',
  }
);

export default JournalEntryModel;
