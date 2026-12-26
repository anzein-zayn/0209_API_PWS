const db = require("../models");
const { Op } = require("sequelize");
const { ok, okMeta, fail, noContent, halaman, cari, param } = require("../utils/response");
const { like, parseId } = require("../utils/query");
const {
  hitungDenda,
  isDateStr,
  toDateStr,
  toInt,
  toFloat,
} = require("../utils/business");
const { httpError } = require("../utils/errors");
const stokService = require("../services/stokService");

const STATUS_DENDA = ["belum_bayar", "lunas"];

const INCLUDE_KMB = [
  {
    model: db.Transaksi,
    as: "transaksi",
    attributes: ["id_transaksi", "tanggal_kembali_rencana", "jumlah", "id_unit"],
    include: [
      {
        model: db.Pelanggan,
        as: "pelanggan",
        attributes: ["id_pelanggan", "nama"],
      },
      {
        model: db.UnitAlat,
        as: "unit",
        attributes: ["id_unit", "nama_unit", "harga_per_hari"],
      },
    ],
  },
];

function formatKembali(row) {
  const k = row.get ? row.get({ plain: true }) : row;
  const t = k.transaksi || {};
  return {
    id: k.id_pengembalian,
    transaksi_id: k.id_transaksi,
    tanggal_aktual: toDateStr(k.tanggal_aktual),
    terlambat_hari: toInt(k.terlambat_hari),
    denda: toFloat(k.denda),
    status_denda: k.status_denda,
    catatan: k.catatan,
    tanggal_kembali_rencana: t.tanggal_kembali_rencana
      ? toDateStr(t.tanggal_kembali_rencana)
      : null,
    jumlah: t.jumlah !== undefined ? toInt(t.jumlah) : null,
    harga_per_hari: t.unit ? toFloat(t.unit.harga_per_hari) : null,
    pelanggan_nama: t.pelanggan ? t.pelanggan.nama : null,
    nama_unit: t.unit ? t.unit.nama_unit : null,
  };
}

async function findKembaliFormatted(id) {
  const row = await db.Pengembalian.findByPk(id, { include: INCLUDE_KMB });
  return row ? formatKembali(row) : null;
}

async function getAll(req, res, next) {
  try {
    const keyword = cari(req.query);
    const and = [];
    if (keyword) {
      const pelIds = await db.Pelanggan.findAll({
        where: { nama: like(keyword) },
        attributes: ["id_pelanggan"],
      });
      const trxIds = pelIds.length
        ? (
            await db.Transaksi.findAll({
              where: { id_pelanggan: { [Op.in]: pelIds.map((p) => p.id_pelanggan) } },
              attributes: ["id_transaksi"],
            })
          ).map((t) => t.id_transaksi)
        : [];
      and.push({
        [Op.or]: [
          { status_denda: like(keyword) },
          { id_transaksi: { [Op.in]: trxIds } },
        ],
      });
    }
    const sd = param(req.query, "status_denda");
    if (sd !== null) and.push({ status_denda: sd });
    const from = param(req.query, "from", "dari");
    if (from !== null) and.push({ tanggal_aktual: { [Op.gte]: from } });
    const to = param(req.query, "to", "sampai");
    if (to !== null) and.push({ tanggal_aktual: { [Op.lte]: to } });
    const where = and.length ? { [Op.and]: and } : {};

    const { page, limit, offset } = halaman(req.query);
    const { count, rows } = await db.Pengembalian.findAndCountAll({
      where,
      include: INCLUDE_KMB,
      order: [["id_pengembalian", "DESC"]],
      limit,
      offset,
    });
    return okMeta(res, rows.map(formatKembali), { page, limit, total: count });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const id = parseId(req);
    const data = id === null ? null : await findKembaliFormatted(id);
    if (!data) return fail(res, "Pengembalian tidak ditemukan", 404);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const d = req.body || {};
    const idTrx = toInt(d.transaksi_id ?? d.id_transaksi, 0);
    const tanggal = d.tanggal_aktual ?? null;
    if (!idTrx || !tanggal) {
      return fail(res, "Validasi gagal", 422, {
        field: "transaksi_id, tanggal_aktual wajib diisi",
      });
    }
    if (!isDateStr(tanggal)) return fail(res, "Format tanggal harus YYYY-MM-DD", 422);
    const statusDenda = d.status_denda ?? "belum_bayar";
    if (!STATUS_DENDA.includes(statusDenda)) {
      return fail(res, "status_denda tidak valid", 422);
    }

    const baru = await db.sequelize.transaction(async (t) => {
      const trx = await db.Transaksi.findByPk(idTrx, {
        include: [{ model: db.UnitAlat, as: "unit", attributes: ["harga_per_hari"] }],
        transaction: t,
      });
      if (!trx) httpError(404, "Transaksi tidak ditemukan");
      if (trx.status === "dikembalikan") {
        httpError(409, "Transaksi ini sudah dikembalikan");
      }
      const sudahAda = await db.Pengembalian.findOne({
        where: { id_transaksi: idTrx },
        transaction: t,
      });
      if (sudahAda) httpError(409, "Data sudah ada (duplikat)");

      const harga = trx.unit ? trx.unit.harga_per_hari : 0;
      const [telat, denda] = hitungDenda(tanggal, trx.tanggal_kembali_rencana, harga);
      const created = await db.Pengembalian.create(
        {
          id_transaksi: idTrx,
          tanggal_aktual: tanggal,
          terlambat_hari: telat,
          denda,
          status_denda: statusDenda,
          catatan: d.catatan ?? null,
        },
        { transaction: t }
      );
      // Status -> dikembalikan: stok unit kembali (pengganti trigger trg_transaksi_au).
      const qty = stokService.allocQty(trx.status, trx.jumlah);
      await trx.update({ status: "dikembalikan" }, { transaction: t });
      if (qty > 0) await stokService.release(trx.id_unit, qty, t);
      return created;
    });
    return ok(res, await findKembaliFormatted(baru.id_pengembalian), "Data berhasil ditambahkan", 201);
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const id = parseId(req);
    const lama = id === null ? null : await db.Pengembalian.findByPk(id, { include: INCLUDE_KMB });
    if (!lama) return fail(res, "Pengembalian tidak ditemukan", 404);

    const d = req.body || {};
    const tanggal = d.tanggal_aktual ?? toDateStr(lama.tanggal_aktual);
    if (!isDateStr(tanggal)) return fail(res, "Format tanggal harus YYYY-MM-DD", 422);
    const statusDenda = d.status_denda ?? lama.status_denda;
    if (!STATUS_DENDA.includes(statusDenda)) {
      return fail(res, "status_denda tidak valid", 422);
    }
    const plain = lama.get({ plain: true });
    const [telat, denda] = hitungDenda(
      tanggal,
      plain.transaksi.tanggal_kembali_rencana,
      plain.transaksi.unit.harga_per_hari
    );
    await lama.update({
      tanggal_aktual: tanggal,
      terlambat_hari: telat,
      denda,
      status_denda: statusDenda,
      catatan: d.catatan ?? lama.catatan,
    });
    return ok(res, await findKembaliFormatted(id), "Data berhasil diperbarui");
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    const id = parseId(req);
    const lama = id === null ? null : await db.Pengembalian.findByPk(id);
    if (!lama) return fail(res, "Pengembalian tidak ditemukan", 404);
    if (toFloat(lama.denda) > 0 && lama.status_denda !== "lunas") {
      return fail(res, "Denda belum lunas, pengembalian tidak dapat dihapus", 409);
    }
    await db.sequelize.transaction(async (t) => {
      const trx = await db.Transaksi.findByPk(lama.id_transaksi, { transaction: t });
      if (trx) {
        // Status -> disewa: stok ditahan kembali (pengganti trigger trg_transaksi_au).
        const oldQty = stokService.allocQty(trx.status, trx.jumlah);
        if (oldQty === 0) await stokService.allocate(trx.id_unit, trx.jumlah, t);
        await trx.update({ status: "disewa" }, { transaction: t });
      }
      await lama.destroy({ transaction: t });
    });
    return noContent(res);
  } catch (err) {
    return next(err);
  }
}

// PATCH /pengembalian/:id/denda
async function updateDenda(req, res, next) {
  try {
    const id = parseId(req);
    const lama = id === null ? null : await db.Pengembalian.findByPk(id);
    if (!lama) return fail(res, "Pengembalian tidak ditemukan", 404);
    const status = (req.body || {}).status_denda ?? null;
    if (!STATUS_DENDA.includes(status)) {
      return fail(res, "status_denda tidak valid", 422);
    }
    await lama.update({ status_denda: status });
    return ok(res, { id, status_denda: status }, "Status denda diperbarui");
  } catch (err) {
    return next(err);
  }
}

module.exports = { getAll, getById, create, update, remove, updateDenda, formatKembali };
