import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import sequelize from '../lib/database.js';

export type AutoSellRunStatus =
  | 'ARMED'
  | 'SKIPPED'
  | 'EXECUTED'
  | 'FAILED'
  | 'ALREADY_EXITED';

export type AutoSellRunStage = 'PRE_CLOSE_SCAN' | 'CLOSE_CONFIRMATION';

export class AutoSellRunModel extends Model<
  InferAttributes<AutoSellRunModel>,
  InferCreationAttributes<AutoSellRunModel>
> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare symbol: string;
  declare tradeDate: string;
  declare stage: AutoSellRunStage;
  declare status: AutoSellRunStatus;
  declare triggerPrice: CreationOptional<number | null>;
  declare yesterdayLow: CreationOptional<number | null>;
  declare closePrice: CreationOptional<number | null>;
  declare quantity: number;
  declare orderId: CreationOptional<string | null>;
  declare journalEntryId: CreationOptional<string | null>;
  declare message: CreationOptional<string | null>;
  declare executedAt: Date;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

AutoSellRunModel.init(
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
    tradeDate: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    stage: {
      type: DataTypes.ENUM('PRE_CLOSE_SCAN', 'CLOSE_CONFIRMATION'),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('ARMED', 'SKIPPED', 'EXECUTED', 'FAILED', 'ALREADY_EXITED'),
      allowNull: false,
    },
    triggerPrice: {
      type: DataTypes.DOUBLE,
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
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    orderId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    journalEntryId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    executedAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'AutoSellRun',
    tableName: 'auto_sell_runs',
  }
);

export default AutoSellRunModel;
