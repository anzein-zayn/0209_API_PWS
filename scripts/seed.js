const bcrypt = require("bcrypt");
const crypto = require("crypto");
const db = require("../models");

// Seed bersih dari schema PHP lama: 1 admin + 5 kategori + 6 unit contoh.
// Password admin dibaca dari SEED_ADMIN_PASSWORD; bila kosong dibuat acak
// dan hanya ditampilkan sekali di output script ini.
async function seed() {
  const email = process.env.SEED_ADMIN_EMAIL || "admin@sewatenda.id";
  const nama = process.env.SEED_ADMIN_NAME || "Admin SewaTenda";
  let password = process.env.SEED_ADMIN_PASSWORD || "";
  let generated = false;
  if (!password) {
    password = crypto.randomBytes(12).toString("base64url");
    generated = true;
  }
  const hash = await bcrypt.hash(password, 10);

  const [admin, created] = await db.User.findOrCreate({
    where: { email },
    defaults: { nama, email, password: hash, role: "admin", aktif: 1 },
  });
  if (!created) {
    await admin.update({ nama, password: hash, role: "admin", aktif: 1 });
  }
  console.log(`Admin seed: ${email} (role=admin)`);
  if (generated) {
    console.log("Password admin dibuat acak (simpan sekarang):", password);
  }

  const kategoriData = [
    ["Tenda", "Tenda dome, flysheet, dan tarp", "tent"],
    ["Carrier", "Carrier 40L sampai 80L", "backpack"],
    ["Sleeping Bag", "Sleeping bag dan blanket", "sleep"],
    ["Matras", "Matras dan ground sheet", "mat"],
    ["Headlamp", "Headlamp dan senter", "light"],
  ];
  const kategoriByNama = {};
  for (const [namaKat, deskripsi, ikon] of kategoriData) {
    const [row] = await db.Kategori.findOrCreate({
      where: { nama: namaKat },
      defaults: { nama: namaKat, deskripsi, ikon, aktif: 1 },
    });
    kategoriByNama[namaKat] = row;
  }
  console.log(`Kategori seed: ${Object.keys(kategoriByNama).length} kategori`);

  const unitData = [
    ["Tenda", "Tenda Dome 4P", 12, "baik", 35000],
    ["Tenda", "Tenda Dome 2P", 8, "baik", 25000],
    ["Carrier", "Carrier 60L", 6, "baik", 30000],
    ["Sleeping Bag", "Sleeping Bag -5C", 10, "baik", 20000],
    ["Matras", "Matras Gulung", 15, "baik", 10000],
    ["Headlamp", "Headlamp LED", 20, "baik", 15000],
  ];
  for (const [kat, namaUnit, stok, kondisi, harga] of unitData) {
    await db.UnitAlat.findOrCreate({
      where: { nama_unit: namaUnit },
      defaults: {
        id_kategori: kategoriByNama[kat].id_kategori,
        nama_unit: namaUnit,
        stok,
        kondisi,
        harga_per_hari: harga,
      },
    });
  }
  console.log(`Unit seed: ${unitData.length} unit contoh`);
}

if (require.main === module) {
  seed()
    .then(async () => {
      console.log("Seed selesai.");
      await db.sequelize.close();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Seed gagal:", err.message);
      await db.sequelize.close().catch(() => {});
      process.exit(1);
    });
}

module.exports = { seed };
