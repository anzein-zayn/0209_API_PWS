const fs = require("fs");
const path = require("path");
const Sequelize = require("sequelize");

const basename = path.basename(__filename);
const env = process.env.NODE_ENV || "development";
const config = require(__dirname + "/../config/config.js")[env];
const db = {};

let sequelize;
if (config.use_env_variable) {
  const connectionUrl = process.env[config.use_env_variable];
  const pg = require("pg");
  // Jangan reserialisasi URI lewat new URL().toString(): password dari Supabase
  // dapat mengandung karakter khusus yang berubah bentuk saat di-encode ulang
  // sehingga autentikasi gagal. Ambil field eksplisit dan decode password-nya.
  const url = new URL(connectionUrl);
  sequelize = new Sequelize({
    database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    host: url.hostname,
    port: url.port ? Number(url.port) : 5432,
    dialect: "postgres",
    dialectModule: pg,
    dialectOptions: {
      ssl: { require: true, rejectUnauthorized: false },
    },
    logging: false,
  });
} else {
  sequelize = new Sequelize({
    ...config,
    logging: config.logging === false ? false : console.log,
  });
}

fs.readdirSync(__dirname)
  .filter(
    (file) =>
      file.indexOf(".") !== 0 &&
      file !== basename &&
      file.slice(-3) === ".js" &&
      file.indexOf(".test.js") === -1
  )
  .forEach((file) => {
    const model = require(path.join(__dirname, file))(sequelize, Sequelize.DataTypes);
    db[model.name] = model;
  });

// --- Relasi (mengikuti sql/schema.sql versi PHP) ---------------------------
// users 1-N refresh_tokens (cascade saat user dihapus)
db.User.hasMany(db.RefreshToken, {
  foreignKey: "id_user",
  as: "refreshTokens",
  onDelete: "CASCADE",
});
db.RefreshToken.belongsTo(db.User, { foreignKey: "id_user", as: "user" });

// kategori 1-N unit_alat
db.Kategori.hasMany(db.UnitAlat, { foreignKey: "id_kategori", as: "unitAlat" });
db.UnitAlat.belongsTo(db.Kategori, { foreignKey: "id_kategori", as: "kategori" });

// pelanggan 1-N transaksi
db.Pelanggan.hasMany(db.Transaksi, { foreignKey: "id_pelanggan", as: "transaksi" });
db.Transaksi.belongsTo(db.Pelanggan, { foreignKey: "id_pelanggan", as: "pelanggan" });

// unit_alat 1-N transaksi
db.UnitAlat.hasMany(db.Transaksi, { foreignKey: "id_unit", as: "transaksi" });
db.Transaksi.belongsTo(db.UnitAlat, { foreignKey: "id_unit", as: "unit" });

// transaksi 1-1 pengembalian
db.Transaksi.hasOne(db.Pengembalian, { foreignKey: "id_transaksi", as: "pengembalian" });
db.Pengembalian.belongsTo(db.Transaksi, { foreignKey: "id_transaksi", as: "transaksi" });

db.sequelize = sequelize;
db.Sequelize = Sequelize;

module.exports = db;
