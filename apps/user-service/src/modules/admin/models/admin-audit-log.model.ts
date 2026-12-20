import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";

export class AdminAuditLog extends Model<
  InferAttributes<AdminAuditLog>,
  InferCreationAttributes<AdminAuditLog>
> {
  declare id: CreationOptional<string>;
  declare actorId: string | null;
  declare actorName: string | null;
  declare actorEmail: string | null;
  declare action: string;
  declare targetType: string;
  declare targetId: string | null;
  declare targetLabel: string | null;
  declare result: CreationOptional<string>;
  declare metadata: Record<string, unknown> | null;
  declare createdAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): void {
    AdminAuditLog.init(
      {
        id: {
          type: DataTypes.CHAR(36),
          primaryKey: true,
          allowNull: false,
          defaultValue: DataTypes.UUIDV4,
        },
        actorId: {
          type: DataTypes.CHAR(36),
          allowNull: true,
          field: "actor_id",
        },
        actorName: {
          type: DataTypes.STRING(100),
          allowNull: true,
          field: "actor_name",
        },
        actorEmail: {
          type: DataTypes.STRING(254),
          allowNull: true,
          field: "actor_email",
        },
        action: {
          type: DataTypes.STRING(80),
          allowNull: false,
        },
        targetType: {
          type: DataTypes.STRING(40),
          allowNull: false,
          field: "target_type",
        },
        targetId: {
          type: DataTypes.STRING(64),
          allowNull: true,
          field: "target_id",
        },
        targetLabel: {
          type: DataTypes.STRING(255),
          allowNull: true,
          field: "target_label",
        },
        result: {
          type: DataTypes.STRING(20),
          allowNull: false,
          defaultValue: "success",
        },
        metadata: {
          type: DataTypes.JSON,
          allowNull: true,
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
        tableName: "admin_audit_logs",
        timestamps: false,
        underscored: true,
        freezeTableName: true,
      },
    );
  }
}
