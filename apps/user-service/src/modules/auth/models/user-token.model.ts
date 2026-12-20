import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";

export type UserTokenType = "email_verification" | "password_reset";

export class UserToken extends Model<
  InferAttributes<UserToken>,
  InferCreationAttributes<UserToken>
> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare type: UserTokenType;
  declare tokenHash: string;
  declare expiresAt: Date;
  declare usedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): void {
    UserToken.init(
      {
        id: {
          type: DataTypes.CHAR(36),
          primaryKey: true,
          allowNull: false,
          defaultValue: DataTypes.UUIDV4,
        },
        userId: {
          type: DataTypes.CHAR(36),
          allowNull: false,
          field: "user_id",
        },
        type: {
          type: DataTypes.ENUM("email_verification", "password_reset"),
          allowNull: false,
        },
        tokenHash: {
          type: DataTypes.CHAR(64),
          allowNull: false,
          field: "token_hash",
        },
        expiresAt: {
          type: DataTypes.DATE,
          allowNull: false,
          field: "expires_at",
        },
        usedAt: {
          type: DataTypes.DATE,
          allowNull: true,
          field: "used_at",
        },
        createdAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: DataTypes.NOW,
          field: "created_at",
        },
      },
      {
        sequelize,
        tableName: "user_tokens",
        timestamps: false,
        underscored: true,
        freezeTableName: true,
      },
    );
  }
}
