module.exports = (sequelize, DataTypes) => {
  const UnitAlat = sequelize.define(
    "UnitAlat",
    {
      id_unit: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      id_kategori: { type: DataTypes.INTEGER, allowNull: false },
      nama_unit: { type: DataTypes.STRING(150), allowNull: false },
      stok: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        validate: { min: 0 },
      },
      kondisi: {
        type: DataTypes.ENUM("baik", "rusak_ringan", "rusak_berat"),
        allowNull: false,
        defaultValue: "baik",
      },
      harga_per_hari: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      // URL gambar dari Supabase Storage (opsional, fitur PWS slide 14-15).
      gambar_url: { type: DataTypes.TEXT, allowNull: true },
    },
    {
      tableName: "unit_alat",
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );
  return UnitAlat;
};
