module.exports = (sequelize, DataTypes) => {
  const Pengembalian = sequelize.define(
    "Pengembalian",
    {
      id_pengembalian: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      id_transaksi: { type: DataTypes.INTEGER, allowNull: false, unique: true },
      tanggal_aktual: { type: DataTypes.DATEONLY, allowNull: false },
      terlambat_hari: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      denda: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      status_denda: {
        type: DataTypes.ENUM("belum_bayar", "lunas"),
        allowNull: false,
        defaultValue: "belum_bayar",
      },
      catatan: { type: DataTypes.TEXT, allowNull: true },
    },
    {
      tableName: "pengembalian",
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );
  return Pengembalian;
};
