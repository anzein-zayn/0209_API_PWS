const db = require("../models");
const { httpError } = require("../utils/errors");

// Di PHP, stok diatur trigger MySQL (trg_transaksi_ai/au/ad). Di versi Node/Sequelize
// alokasi stok dihitung dari status transaksi:
//   status 'dikembalikan' -> alokasi 0 (unit sudah kembali ke stok)
//   status lain           -> alokasi = jumlah
// Semua perubahan berjalan di dalam satu transaksi DB agar atomik.

function lockOption(transaction) {
  if (!transaction) return {};
  return db.sequelize.getDialect() === "postgres"
    ? { transaction, lock: transaction.LOCK.UPDATE }
    : { transaction };
}

async function getUnit(unitId, transaction = null) {
  const unit = await db.UnitAlat.findByPk(unitId, lockOption(transaction));
  return unit;
}

async function allocate(unitId, qty, transaction) {
  const unit = await getUnit(unitId, transaction);
  if (!unit) httpError(404, "Unit alat tidak ditemukan");
  if (unit.stok < qty) httpError(409, "Stok tidak mencukupi");
  await unit.decrement("stok", { by: qty, transaction });
  return unit;
}

async function release(unitId, qty, transaction) {
  const unit = await getUnit(unitId, transaction);
  if (!unit) httpError(404, "Unit alat tidak ditemukan");
  await unit.increment("stok", { by: qty, transaction });
  return unit;
}

function allocQty(status, jumlah) {
  return status === "dikembalikan" ? 0 : jumlah;
}

// Lepas alokasi lama lalu ambil alokasi baru (dipakai update transaksi & ganti status).
async function reallocate(oldTrx, newUnitId, newStatus, newJumlah, transaction) {
  const oldQty = allocQty(oldTrx.status, oldTrx.jumlah);
  if (oldQty > 0) await release(oldTrx.id_unit, oldQty, transaction);
  const newQty = allocQty(newStatus, newJumlah);
  if (newQty > 0) await allocate(newUnitId, newQty, transaction);
}

module.exports = { getUnit, allocate, release, allocQty, reallocate };
