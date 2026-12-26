const db = require("../models");
const { Op } = require("sequelize");
const { okMeta, fail, param } = require("../utils/response");
const { kodeTrx, toDateStr, toInt, toFloat } = require("../utils/business");
const { generatePdf } = require("../utils/pdf");

// GET /laporan/transaksi | /laporan/pengembalian ?format=json|pdf|xlsx&from=&to=
// CATATAN kompatibilitas: format=xlsx pada versi PHP menghasilkan CSV
// (Content-Type text/csv, filename laporan-<jenis>.csv). Perilaku itu dipertahankan.
async function laporan(req, res, next) {
  try {
    const jenis = req.params.jenis;
    if (!["transaksi", "pengembalian"].includes(jenis)) {
      return fail(res, "Jenis laporan tidak valid", 422);
    }
    const format = String(req.query.format || "json").toLowerCase();
    if (!["json", "pdf", "xlsx"].includes(format)) {
      return fail(res, "Format tidak didukung", 422);
    }

    const from = param(req.query, "from", "dari");
    const to = param(req.query, "to", "sampai");
    let rows;
    let judul;

    if (jenis === "transaksi") {
      const where = {};
      if (from !== null) where.tanggal_sewa = { [Op.gte]: from };
      if (to !== null)
        where.tanggal_sewa = { ...(where.tanggal_sewa || {}), [Op.lte]: to };
      const found = await db.Transaksi.findAll({
        attributes: ["id_transaksi", "tanggal_sewa", "total_biaya", "status"],
        where,
        order: [["tanggal_sewa", "DESC"]],
      });
      rows = found.map((r) => {
        const t = r.get({ plain: true });
        return {
          id: t.id_transaksi,
          tanggal_sewa: toDateStr(t.tanggal_sewa),
          total_biaya: toFloat(t.total_biaya),
          status: t.status,
          kode: kodeTrx(t.id_transaksi),
        };
      });
      judul = "Laporan Transaksi SewaTenda";
    } else {
      const where = {};
      if (from !== null) where.tanggal_aktual = { [Op.gte]: from };
      if (to !== null)
        where.tanggal_aktual = { ...(where.tanggal_aktual || {}), [Op.lte]: to };
      const found = await db.Pengembalian.findAll({
        attributes: [
          "id_pengembalian",
          "id_transaksi",
          "tanggal_aktual",
          "terlambat_hari",
          "denda",
          "status_denda",
        ],
        where,
        order: [["tanggal_aktual", "DESC"]],
      });
      rows = found.map((r) => {
        const k = r.get({ plain: true });
        return {
          id: k.id_pengembalian,
          transaksi_id: k.id_transaksi,
          tanggal_aktual: toDateStr(k.tanggal_aktual),
          terlambat_hari: toInt(k.terlambat_hari),
          denda: toFloat(k.denda),
          status_denda: k.status_denda,
        };
      });
      judul = "Laporan Pengembalian & Denda SewaTenda";
    }

    if (format === "pdf") {
      const lines = rows.map((r) =>
        Object.entries(r)
          .map(([k, v]) => `${k}: ${v}`)
          .join(" | ")
      );
      const pdf = generatePdf(judul, lines);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", 'inline; filename="document.pdf"');
      return res.send(pdf);
    }

    if (format === "xlsx") {
      const header = Object.keys(rows[0] || { id: true });
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const csv =
        header.join(",") +
        "\n" +
        rows.map((r) => header.map((h) => esc(r[h])).join(",")).join("\n") +
        (rows.length ? "\n" : "");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="laporan-${jenis}.csv"`
      );
      return res.send(csv);
    }

    return okMeta(res, rows, { jenis, total: rows.length });
  } catch (err) {
    return next(err);
  }
}

module.exports = { laporan };
