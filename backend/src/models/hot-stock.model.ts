import { Model, DataTypes } from 'sequelize';
import sequelize from '../lib/database.js';
import User from './user.model.js';

export interface HotStockAttributes {
  id: string;
  userId: string;
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  index: string;
  marketCap: string;
  exchange: string;
  bullish: boolean;
  nearATH: boolean;
  high52Week: number;
  createdAt: Date;
  updatedAt: Date;
}

interface HotStockCreationAttributes extends Omit<HotStockAttributes, 'id' | 'createdAt' | 'updatedAt'> {
  userId: string;
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  index: string;
  marketCap: string;
  exchange: string;
  bullish: boolean;
  nearATH: boolean;
  high52Week: number;
}

class HotStock extends Model<HotStockAttributes, HotStockCreationAttributes> implements HotStockAttributes {
  public id!: string;
  public userId!: string;
  public symbol!: string;
  public name!: string;
  public price!: number;
  public change!: number;
  public changePercent!: number;
  public volume!: number;
  public index!: string;
  public marketCap!: string;
  public exchange!: string;
  public bullish!: boolean;
  public nearATH!: boolean;
  public high52Week!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

HotStock.init(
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
    price: {
      type: DataTypes.FLOAT,
      allowNull: false,
    },
    change: {
      type: DataTypes.FLOAT,
      allowNull: false,
    },
    changePercent: {
      type: DataTypes.FLOAT,
      allowNull: false,
    },
    volume: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },
    index: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    marketCap: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    exchange: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    bullish: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
    },
    nearATH: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
    },
    high52Week: {
      type: DataTypes.FLOAT,
      allowNull: false,
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'hot_stocks',
    timestamps: true,
  }
);

export default HotStock;
