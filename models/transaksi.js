module.exports = (sequelize, DataTypes) => {
  const Transaksi = sequelize.define(
    "Transaksi",
    {
      id_transaksi: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      id_pelanggan: { type: DataTypes.INTEGER, allowNull: false },
      id_unit: { type: DataTypes.INTEGER, allowNull: false },
      jumlah: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      tanggal_sewa: { type: DataTypes.DATEONLY, allowNull: false },
      tanggal_kembali_rencana: { type: DataTypes.DATEONLY, allowNull: false },
      total_biaya: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      status: {
        type: DataTypes.ENUM("disewa", "dikembalikan", "terlambat"),
        allowNull: false,
        defaultValue: "disewa",
      },
    },
    {
      tableName: "transaksi",
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );
  return Transaksi;
};
