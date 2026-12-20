import { DataTypes, type QueryInterface } from "sequelize";
import type { MigrationFn } from "umzug";

export const up: MigrationFn<QueryInterface> = async ({ context }) => {
  await context.createTable("admin_audit_logs", {
    id: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      primaryKey: true,
    },
    actor_id: {
      type: DataTypes.CHAR(36),
      allowNull: true,
    },
    actor_name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    actor_email: {
      type: DataTypes.STRING(254),
      allowNull: true,
    },
    action: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    target_type: {
      type: DataTypes.STRING(40),
      allowNull: false,
    },
    target_id: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    target_label: {
      type: DataTypes.STRING(255),
      allowNull: true,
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
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  });

  await context.addIndex("admin_audit_logs", ["created_at"], {
    name: "idx_admin_audit_logs_created_at",
  });

  await context.addIndex("admin_audit_logs", ["action", "created_at"], {
    name: "idx_admin_audit_logs_action_created",
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context }) => {
  await context.dropTable("admin_audit_logs");
};
