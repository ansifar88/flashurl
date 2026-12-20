import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";

export class RefreshSession extends Model<
  InferAttributes<RefreshSession>,
  InferCreationAttributes<RefreshSession>
> {
  declare id: string;
  declare userId: string;
  declare familyId: string;
  declare tokenHash: string;
  declare userAgent: CreationOptional<string | null>;
  declare ipAddress: CreationOptional<string | null>;
  declare expiresAt: Date;
  declare revokedAt: CreationOptional<Date | null>;
  declare replacedById: CreationOptional<string | null>;
  declare lastUsedAt: CreationOptional<Date>;
  declare createdAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): void {
    RefreshSession.init(
      {
        id: {
          type: DataTypes.CHAR(36),
          primaryKey: true,
          allowNull: false,
        },
        userId: {
          type: DataTypes.CHAR(36),
          allowNull: false,
          field: "user_id",
        },
        familyId: {
          type: DataTypes.CHAR(36),
          allowNull: false,
          field: "family_id",
        },
        tokenHash: {
          type: DataTypes.CHAR(64),
          allowNull: false,
          field: "token_hash",
        },
        userAgent: {
          type: DataTypes.STRING(512),
          allowNull: true,
          field: "user_agent",
        },
        ipAddress: {
          type: DataTypes.STRING(64),
          allowNull: true,
          field: "ip_address",
        },
        expiresAt: {
          type: DataTypes.DATE,
          allowNull: false,
          field: "expires_at",
        },
        revokedAt: {
          type: DataTypes.DATE,
          allowNull: true,
          field: "revoked_at",
        },
        replacedById: {
          type: DataTypes.CHAR(36),
          allowNull: true,
          field: "replaced_by_id",
        },
        lastUsedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: DataTypes.NOW,
          field: "last_used_at",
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
        tableName: "refresh_sessions",
        timestamps: false,
        underscored: true,
        freezeTableName: true,
      },
    );
  }
}
