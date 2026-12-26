module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define(
    "User",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      nama: { type: DataTypes.STRING(100), allowNull: false },
      email: { type: DataTypes.STRING(150), allowNull: false, unique: true },
      password: { type: DataTypes.STRING, allowNull: false },
      role: {
        type: DataTypes.ENUM("admin", "staf"),
        allowNull: false,
        defaultValue: "staf",
      },
      // INTEGER 0/1 (bukan BOOLEAN) agar JSON sama seperti PHP: aktif: 1/0.
      aktif: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    },
    {
      tableName: "users",
      createdAt: "created_at",
      updatedAt: false,
    }
  );
  return User;
};
