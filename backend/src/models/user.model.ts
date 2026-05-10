import { Model, DataTypes } from 'sequelize';
import sequelize from '../lib/database.js';

export interface UserAttributes {
  id: string;
  username: string;
  password: string;
  email?: string;
  angelClientId: string;
  angelPin: string;
  angelTotpSecret?: string;
  angelApiKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

interface UserCreationAttributes extends Omit<UserAttributes, 'id' | 'createdAt' | 'updatedAt'> {
  username: string;
  password: string;
  email?: string;
  angelClientId: string;
  angelPin: string;
  angelTotpSecret?: string;
  angelApiKey?: string;
}

class User extends Model<UserAttributes, UserCreationAttributes> implements UserAttributes {
  public id!: string;
  public username!: string;
  public password!: string;
  public email?: string;
  public angelClientId!: string;
  public angelPin!: string;
  public angelTotpSecret?: string;
  public angelApiKey?: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

User.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    username: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
    password: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    angelClientId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    angelPin: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    angelTotpSecret: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    angelApiKey: {
      type: DataTypes.STRING,
      allowNull: true,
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
    tableName: 'users',
    timestamps: true,
  }
);

export default User;
