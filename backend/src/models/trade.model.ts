import { DataTypes, Model, type InferAttributes, type InferCreationAttributes, type CreationOptional } from 'sequelize';
import sequelize from '../lib/database.js';

export class TradeModel extends Model<InferAttributes<TradeModel>, InferCreationAttributes<TradeModel>> {
  declare id: string;
  declare direction: 'LONG' | 'SHORT';
  declare symbol: string;
  declare entryPrice: number;
  declare stopLoss: number;
  declare target: number;
  declare quantity: number;
  declare timestamp: string;
  declare status: 'OPEN' | 'CLOSED';
  declare isPaper: boolean;
  declare exitPrice: CreationOptional<number | null>;
  declare pnl: CreationOptional<number | null>;
  declare token: CreationOptional<string | null>;
  declare stopLossPrice: CreationOptional<number | null>;
  declare niftyEntryPrice: CreationOptional<number | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

TradeModel.init(
  {
    id: {
      type: DataTypes.STRING,
      primaryKey: true,
    },
    direction: {
      type: DataTypes.ENUM('LONG', 'SHORT'),
      allowNull: false,
    },
    symbol: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    entryPrice: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    stopLoss: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    target: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    timestamp: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('OPEN', 'CLOSED'),
      allowNull: false,
    },
    isPaper: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
    },
    exitPrice: {
      type: DataTypes.DOUBLE,
      allowNull: true,
    },
    pnl: {
      type: DataTypes.DOUBLE,
      allowNull: true,
    },
    token: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    stopLossPrice: {
      type: DataTypes.DOUBLE,
      allowNull: true,
    },
    niftyEntryPrice: {
      type: DataTypes.DOUBLE,
      allowNull: true,
    },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'Trade',
    tableName: 'trades',
  }
);

export default TradeModel;
