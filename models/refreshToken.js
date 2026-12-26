module.exports = (sequelize, DataTypes) => {
  const RefreshToken = sequelize.define(
    "RefreshToken",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      id_user: { type: DataTypes.INTEGER, allowNull: false },
      // Refresh token disimpan sebagai hash SHA-256, bukan token polos.
      token_hash: { type: DataTypes.STRING(128), allowNull: false, unique: true },
      revoked: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      expires_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
      tableName: "refresh_tokens",
      createdAt: "created_at",
      updatedAt: false,
    }
  );
  return RefreshToken;
};
