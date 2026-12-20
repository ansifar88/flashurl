import {
  DataTypes,
  Model,
  type InferAttributes,
  type InferCreationAttributes,
  type CreationOptional,
  type Sequelize,
} from "sequelize";

export class ClickEvent extends Model<
  InferAttributes<ClickEvent>,
  InferCreationAttributes<ClickEvent>
> {
  declare id: CreationOptional<string>;
  declare eventId: string;
  declare shortCode: string;
  declare referrer: CreationOptional<string | null>;
  declare userAgent: CreationOptional<string | null>;
  declare deviceType: CreationOptional<string>;
  declare browser: CreationOptional<string>;
  declare os: CreationOptional<string>;
  declare isBot: CreationOptional<boolean>;
  declare countryCode: CreationOptional<string | null>;
  declare region: CreationOptional<string | null>;
  declare clickedAt: Date;
  declare createdAt: CreationOptional<Date>;

  static initialize(sequelize: Sequelize): void {
    ClickEvent.init(
      {
        id: {
          type: DataTypes.CHAR(36),
          primaryKey: true,
          defaultValue: DataTypes.UUIDV4,
        },

        eventId: {
          type: DataTypes.CHAR(36),
          allowNull: false,
          unique: true,
          field: "event_id",
        },

        shortCode: {
          type: DataTypes.STRING(16),
          allowNull: false,
          field: "short_code",
        },

        referrer: {
          type: DataTypes.STRING(2048),
          allowNull: true,
        },

        userAgent: {
          type: DataTypes.TEXT,
          allowNull: true,
          field: "user_agent",
        },

        deviceType: {
          type: DataTypes.STRING(32),
          allowNull: false,
          defaultValue: "Unknown",
          field: "device_type",
        },

        browser: {
          type: DataTypes.STRING(64),
          allowNull: false,
          defaultValue: "Unknown",
          field: "browser",
        },

        os: {
          type: DataTypes.STRING(64),
          allowNull: false,
          defaultValue: "Unknown",
          field: "os",
        },

        isBot: {
          type: DataTypes.BOOLEAN,
          allowNull: false,
          defaultValue: false,
          field: "is_bot",
        },

        countryCode: {
          type: DataTypes.STRING(8),
          allowNull: true,
          field: "country_code",
        },

        region: {
          type: DataTypes.STRING(100),
          allowNull: true,
        },

        clickedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          field: "clicked_at",
        },

        createdAt: {
          type: DataTypes.DATE,
          allowNull: false,
          field: "created_at",
        },
      },
      {
        sequelize,
        tableName: "click_events",
        timestamps: true,
        createdAt: "createdAt",
        updatedAt: false,
        underscored: true,
        indexes: [
          {
            unique: true,
            fields: ["event_id"],
            name: "uq_click_events_event_id",
          },
          {
            fields: ["short_code", "clicked_at"],
            name: "idx_click_events_short_code_clicked_at",
          },
          {
            fields: ["clicked_at"],
            name: "idx_click_events_clicked_at",
          },
          {
            fields: ["short_code", "is_bot", "clicked_at"],
            name: "idx_click_events_short_bot_clicked",
          },
          {
            fields: ["country_code"],
            name: "idx_click_events_country_code",
          },
        ],
      },
    );
  }
}
