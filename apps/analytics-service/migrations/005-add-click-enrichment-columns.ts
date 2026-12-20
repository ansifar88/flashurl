import { DataTypes, type QueryInterface } from "sequelize";

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.addColumn("click_events", "device_type", {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: "Unknown",
  });

  await queryInterface.addColumn("click_events", "browser", {
    type: DataTypes.STRING(64),
    allowNull: false,
    defaultValue: "Unknown",
  });

  await queryInterface.addColumn("click_events", "os", {
    type: DataTypes.STRING(64),
    allowNull: false,
    defaultValue: "Unknown",
  });

  await queryInterface.addColumn("click_events", "is_bot", {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  });

  await queryInterface.addColumn("click_events", "country_code", {
    type: DataTypes.STRING(8),
    allowNull: true,
  });

  await queryInterface.addColumn("click_events", "region", {
    type: DataTypes.STRING(100),
    allowNull: true,
  });

  await queryInterface.addIndex(
    "click_events",
    ["short_code", "is_bot", "clicked_at"],
    {
      name: "idx_click_events_short_bot_clicked",
    },
  );

  await queryInterface.addIndex("click_events", ["country_code"], {
    name: "idx_click_events_country_code",
  });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeIndex(
    "click_events",
    "idx_click_events_country_code",
  );
  await queryInterface.removeIndex(
    "click_events",
    "idx_click_events_short_bot_clicked",
  );
  await queryInterface.removeColumn("click_events", "region");
  await queryInterface.removeColumn("click_events", "country_code");
  await queryInterface.removeColumn("click_events", "is_bot");
  await queryInterface.removeColumn("click_events", "os");
  await queryInterface.removeColumn("click_events", "browser");
  await queryInterface.removeColumn("click_events", "device_type");
}
