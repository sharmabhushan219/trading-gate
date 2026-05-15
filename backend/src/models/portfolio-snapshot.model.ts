import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import sequelize from '../lib/database.js';

export type SnapshotKind = 'INTRADAY' | 'PRE_CLOSE_SCAN' | 'END_OF_DAY';

export class PortfolioSnapshotModel extends Model<
  InferAttributes<PortfolioSnapshotModel>,
  InferCreationAttributes<PortfolioSnapshotModel>
> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare snapshotDate: string;
  declare snapshotAt: Date;
  declare kind: SnapshotKind;
  declare totalInvestment: number;
  declare currentValue: number;
  declare unrealisedPnL: number;
  declare realisedPnL: number;
  declare netPnL: number;
  declare holdingsCount: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

PortfolioSnapshotModel.init(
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
    snapshotDate: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    snapshotAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    kind: {
      type: DataTypes.ENUM('INTRADAY', 'PRE_CLOSE_SCAN', 'END_OF_DAY'),
      allowNull: false,
      defaultValue: 'INTRADAY',
    },
    totalInvestment: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    currentValue: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    unrealisedPnL: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    realisedPnL: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    netPnL: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    holdingsCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'PortfolioSnapshot',
    tableName: 'portfolio_snapshots',
  }
);

export default PortfolioSnapshotModel;
