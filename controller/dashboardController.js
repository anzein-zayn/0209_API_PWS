const db = require("../models");
const { Op, literal } = require("sequelize");
const { ok } = require("../utils/response");
const { todayStr, toDateStr, toFloat } = require("../utils/business");

// GET /dashboard/summary (dashboard.php)
async function summary(req, res, next) {
  try {
    const today = todayStr();
    const [totalUnit, transaksiAktif, terlambat, totalTransaksi, totalPelanggan, semuaDenda] =
      await Promise.all([
        db.UnitAlat.sum("stok"),
        db.Transaksi.count({ where: { status: { [Op.in]: ["disewa", "terlambat"] } } }),
        db.Transaksi.count({
          where: {
            status: { [Op.in]: ["disewa", "terlambat"] },
            tanggal_kembali_rencana: { [Op.lt]: today },
            id_transaksi: {
              [Op.notIn]: literal("(SELECT id_transaksi FROM pengembalian)"),
            },
          },
        }),
        db.Transaksi.count(),
        db.Pelanggan.count(),
        db.Pengembalian.findAll({ attributes: ["denda", "tanggal_aktual"] }),
      ]);

    const now = new Date();
    const totalDendaBulanIni = semuaDenda
      .filter((k) => {
        const t = toDateStr(k.tanggal_aktual);
        return (
          Number(t.slice(0, 4)) === now.getFullYear() &&
          Number(t.slice(5, 7)) === now.getMonth() + 1
        );
      })
      .reduce((sum, k) => sum + toFloat(k.denda), 0);

    return ok(res, {
      total_unit: Number(totalUnit || 0),
      transaksi_aktif: transaksiAktif,
      terlambat,
      total_denda_bulan_ini: Math.round(totalDendaBulanIni * 100) / 100,
      total_transaksi: totalTransaksi,
      total_pelanggan: totalPelanggan,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { summary };
