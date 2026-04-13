import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import sequelize from '../lib/database.js';

export type LearningOutcome = 'PENDING' | 'WIN' | 'LOSS' | 'FLAT';

export class TradeLearningModel extends Model<
  InferAttributes<TradeLearningModel>,
  InferCreationAttributes<TradeLearningModel>
> {
  declare tradeId: string;
  declare direction: 'LONG' | 'SHORT';
  declare trendStrength: number;
  declare rsiStrength: number;
  declare macdStrength: number;
  declare levelPressure: number;
  declare breakoutStrength: number;
  declare volatilityCompression: number;
  declare rangeExpansion: number;
  declare volumeSpike: number;
  declare candleBodyStrength: number;
  declare sharpMoveProbability: number;
  declare directionConfidence: number;
  declare outcome: LearningOutcome;
  declare pnl: CreationOptional<number | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

TradeLearningModel.init(
  {
    tradeId: {
      type: DataTypes.STRING,
      primaryKey: true,
    },
    direction: {
      type: DataTypes.ENUM('LONG', 'SHORT'),
      allowNull: false,
    },
    trendStrength: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    rsiStrength: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    macdStrength: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    levelPressure: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    breakoutStrength: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    volatilityCompression: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    rangeExpansion: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    volumeSpike: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    candleBodyStrength: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    sharpMoveProbability: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    directionConfidence: {
      type: DataTypes.DOUBLE,
      allowNull: false,
    },
    outcome: {
      type: DataTypes.ENUM('PENDING', 'WIN', 'LOSS', 'FLAT'),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    pnl: {
      type: DataTypes.DOUBLE,
      allowNull: true,
    },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'TradeLearning',
    tableName: 'trade_learning',
  }
);

export default TradeLearningModel;
