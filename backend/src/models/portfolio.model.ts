import { Model, DataTypes } from 'sequelize';
import sequelize from '../lib/database.js';
import User from './user.model.js';

export interface PortfolioAttributes {
  id: string;
  userId: string;
  symbol: string;
  name: string;
  quantity: number;
  averagePrice: number;
  currentPrice: number;
  totalValue: number;
  profitLoss: number;
  profitLossPercentage: number;
  exchange: string;
  productType: string;
  createdAt: Date;
  updatedAt: Date;
}

interface PortfolioCreationAttributes extends Omit<PortfolioAttributes, 'id' | 'createdAt' | 'updatedAt'> {
  userId: string;
  symbol: string;
  name: string;
  quantity: number;
  averagePrice: number;
  currentPrice: number;
  totalValue: number;
  profitLoss: number;
  profitLossPercentage: number;
  exchange: string;
  productType: string;
}

class Portfolio extends Model<PortfolioAttributes, PortfolioCreationAttributes> implements PortfolioAttributes {
  public id!: string;
  public userId!: string;
  public symbol!: string;
  public name!: string;
  public quantity!: number;
  public averagePrice!: number;
  public currentPrice!: number;
  public totalValue!: number;
  public profitLoss!: number;
  public profitLossPercentage!: number;
  public exchange!: string;
  public productType!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Portfolio.init(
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
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    averagePrice: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    currentPrice: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    totalValue: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    profitLoss: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    profitLossPercentage: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    exchange: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    productType: {
      type: DataTypes.STRING,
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
    tableName: 'portfolios',
    timestamps: true,
  }
);

export default Portfolio;
