import { DataTypes, Model, InferAttributes, InferCreationAttributes } from 'sequelize';
import database from '../lib/database.js';
import User from './user.model.js';

export class PositionAutoSellRule extends Model<
  InferAttributes<PositionAutoSellRule>,
  InferCreationAttributes<PositionAutoSellRule>
> {
  declare id: string;
  declare userId: string;
  declare symbol: string;
  declare name: string;
  declare quantity: number;
  declare currentPrice: number;
  declare stopLoss: number;
  declare target: number;
  declare enabled: boolean;
  declare triggered: boolean; // whether the rule has been executed/triggered
  declare triggerReason: string | null; // 'STOP_LOSS' | 'TARGET' | null
  declare orderId: string | null;
  declare executedPrice: number | null;
  declare executedAt: Date | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

PositionAutoSellRule.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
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
    currentPrice: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    stopLoss: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    target: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
    enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    triggered: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    triggerReason: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    orderId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    executedPrice: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
    },
    executedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
    updatedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize: database,
    modelName: 'PositionAutoSellRule',
    tableName: 'position_auto_sell_rules',
    timestamps: true,
  }
);

export default PositionAutoSellRule;
