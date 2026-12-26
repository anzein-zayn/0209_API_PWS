const db = require("../models");

// Pemeriksaan koneksi database yang dipakai .env saat ini (dialect saja
// yang ditampilkan; connection string dan password tidak pernah dicetak).
async function main() {
  console.log(`Dialect: ${db.sequelize.getDialect()}`);
  await db.sequelize.authenticate();
  const counts = {};
  for (const name of ["User", "Kategori", "UnitAlat", "Pelanggan", "Transaksi", "Pengembalian"]) {
    counts[name] = await db[name].count();
  }
  console.log("Koneksi database OK. Jumlah baris saat ini:", counts);
}

if (require.main === module) {
  main()
    .then(async () => {
      await db.sequelize.close();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Koneksi database gagal:", err.message);
      await db.sequelize.close().catch(() => {});
      process.exit(1);
    });
}

module.exports = { main };
