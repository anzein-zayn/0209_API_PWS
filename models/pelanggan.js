module.exports = (sequelize, DataTypes) => {
  const Pelanggan = sequelize.define(
    "Pelanggan",
    {
      id_pelanggan: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      nama: { type: DataTypes.STRING(150), allowNull: false },
      no_telepon: { type: DataTypes.STRING(30), allowNull: false },
      alamat: { type: DataTypes.TEXT, allowNull: true },
      catatan: { type: DataTypes.TEXT, allowNull: true },
    },
    {
      tableName: "pelanggan",
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );
  return Pelanggan;
};
