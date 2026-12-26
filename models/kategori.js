module.exports = (sequelize, DataTypes) => {
  const Kategori = sequelize.define(
    "Kategori",
    {
      id_kategori: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      nama: { type: DataTypes.STRING(100), allowNull: false },
      deskripsi: { type: DataTypes.TEXT, allowNull: true },
      ikon: { type: DataTypes.STRING(100), allowNull: true },
      aktif: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    },
    {
      tableName: "kategori",
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );
  return Kategori;
};
