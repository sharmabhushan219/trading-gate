import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import sequelize from '../lib/database.js';

export type MarketNewsImpact = 'HIGH' | 'MEDIUM' | 'LOW';

export class MarketNewsModel extends Model<
  InferAttributes<MarketNewsModel>,
  InferCreationAttributes<MarketNewsModel>
> {
  declare id: CreationOptional<string>;
  declare headline: string;
  declare summary: string;
  declare link: string;
  declare linkHash: string;
  declare source: string;
  declare impact: MarketNewsImpact;
  declare category: string;
  declare publishedAt: Date;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

MarketNewsModel.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    headline: {
      type: DataTypes.STRING(512),
      allowNull: false,
    },
    summary: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: '',
    },
    link: {
      type: DataTypes.STRING(1024),
      allowNull: false,
    },
    linkHash: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
    source: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    impact: {
      type: DataTypes.ENUM('HIGH', 'MEDIUM', 'LOW'),
      allowNull: false,
      defaultValue: 'LOW',
    },
    category: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'markets',
    },
    publishedAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'MarketNews',
    tableName: 'market_news',
  }
);

export default MarketNewsModel;
