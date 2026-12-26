const db = require("../models");
const { Op } = require("sequelize");
const {
  ok,
  okMeta,
  fail,
  noContent,
  halaman,
  cari,
  param,
} = require("../utils/response");
const { like, parseId } = require("../utils/query");
const {
  hariSewa,
  hitungDenda,
  kodeTrx,
  formatRupiah,
  isDateStr,
  toDateStr,
  toInt,
  toFloat,
  statusEfektif,
} = require("../utils/business");
const { httpError } = require("../utils/errors");
const stokService = require("../services/stokService");
const { generatePdf } = require("../utils/pdf");

const STATUS = ["disewa", "dikembalikan", "terlambat"];

const INCLUDE_TRX = [
  {
    model: db.Pelanggan,
    as: "pelanggan",
    attributes: ["id_pelanggan", "nama", "no_telepon"],
  },
  {
    model: db.UnitAlat,
    as: "unit",
    attributes: ["id_unit", "nama_unit", "harga_per_hari"],
  },
];

async function formatTrx(row) {
  const t = row.get ? row.get({ plain: true }) : row;
  const status = await statusEfektif(db.Transaksi, db.Pengembalian, t);
  return {
    id: t.id_transaksi,
    kode: kodeTrx(t.id_transaksi),
    pelanggan_id: t.id_pelanggan,
    unit_id: t.id_unit,
    jumlah: toInt(t.jumlah),
    tanggal_sewa: toDateStr(t.tanggal_sewa),
    tanggal_rencana_kembali: toDateStr(t.tanggal_kembali_rencana),
    total_biaya: toFloat(t.total_biaya),
    status,
    pelanggan: {
      nama: t.pelanggan ? t.pelanggan.nama : null,
      telepon: t.pelanggan ? t.pelanggan.no_telepon : "",
    },
    unit: {
      nama: t.unit ? t.unit.nama_unit : null,
      harga_sewa: t.unit ? toFloat(t.unit.harga_per_hari) : 0,
    },
  };
}

async function findTrxFormatted(id) {
  const row = await db.Transaksi.findByPk(id, { include: INCLUDE_TRX });
  return row ? formatTrx(row) : null;
}

async function getAll(req, res, next) {
  try {
    const keyword = cari(req.query);
    const and = [];
    if (keyword) {
      // (p.nama LIKE ? OR t.status LIKE ?) seperti PHP, lewat daftar pelanggan cocok.
      const pelIds = await db.Pelanggan.findAll({
        where: { nama: like(keyword) },
        attributes: ["id_pelanggan"],
      });
      const ids = pelIds.map((p) => p.id_pelanggan);
      and.push({
        [Op.or]: [{ status: like(keyword) }, { id_pelanggan: { [Op.in]: ids } }],
      });
    }
    const status = param(req.query, "status");
    if (status !== null) and.push({ status });
    const from = param(req.query, "from", "dari");
    if (from !== null) and.push({ tanggal_sewa: { [Op.gte]: from } });
    const to = param(req.query, "to", "sampai");
    if (to !== null) and.push({ tanggal_sewa: { [Op.lte]: to } });
    const where = and.length ? { [Op.and]: and } : {};

    const { page, limit, offset } = halaman(req.query);
    const { count, rows } = await db.Transaksi.findAndCountAll({
      where,
      include: INCLUDE_TRX,
      order: [["id_transaksi", "DESC"]],
      limit,
      offset,
    });
    const data = await Promise.all(rows.map(formatTrx));
    return okMeta(res, data, { page, limit, total: count });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const id = parseId(req);
    const data = id === null ? null : await findTrxFormatted(id);
    if (!data) return fail(res, "Transaksi tidak ditemukan", 404);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const d = req.body || {};
    const idPelanggan = toInt(d.pelanggan_id ?? d.id_pelanggan, 0);
    const idUnit = toInt(d.unit_id ?? d.id_unit, 0);
    const tglKembali = d.tanggal_rencana_kembali ?? d.tanggal_kembali_rencana ?? null;
    if (!idPelanggan || !idUnit || d.jumlah === undefined || !d.tanggal_sewa || !tglKembali) {
      return fail(res, "Validasi gagal", 422, {
        field: "pelanggan_id, unit_id, jumlah, tanggal_sewa, tanggal_rencana_kembali wajib diisi",
      });
    }
    if (!isDateStr(d.tanggal_sewa) || !isDateStr(tglKembali)) {
      return fail(res, "Format tanggal harus YYYY-MM-DD", 422);
    }
    if (tglKembali < d.tanggal_sewa) {
      return fail(res, "Tanggal rencana kembali tidak boleh sebelum tanggal sewa", 422);
    }
    const jumlah = toInt(d.jumlah, NaN);
    if (Number.isNaN(jumlah) || jumlah < 1) {
      return fail(res, "Validasi gagal", 422, { jumlah: "Jumlah minimal 1" });
    }

    const trx = await db.sequelize.transaction(async (t) => {
      const unit = await stokService.getUnit(idUnit, t);
      if (!unit) httpError(404, "Unit alat tidak ditemukan");
      if (unit.stok < jumlah) httpError(409, "Stok tidak mencukupi");
      const pelanggan = await db.Pelanggan.findByPk(idPelanggan, { transaction: t });
      if (!pelanggan) httpError(404, "Pelanggan tidak ditemukan");

      const total =
        toFloat(unit.harga_per_hari) * jumlah * hariSewa(d.tanggal_sewa, tglKembali);
      const created = await db.Transaksi.create(
        {
          id_pelanggan: idPelanggan,
          id_unit: idUnit,
          jumlah,
          tanggal_sewa: d.tanggal_sewa,
          tanggal_kembali_rencana: tglKembali,
          total_biaya: total,
          status: "disewa",
        },
        { transaction: t }
      );
      await stokService.allocate(idUnit, jumlah, t);
      return created;
    });
    return ok(res, await findTrxFormatted(trx.id_transaksi), "Data berhasil ditambahkan", 201);
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const id = parseId(req);
    const lama = id === null ? null : await db.Transaksi.findByPk(id);
    if (!lama) return fail(res, "Transaksi tidak ditemukan", 404);

    const d = req.body || {};
    const jumlah = d.jumlah !== undefined ? toInt(d.jumlah, NaN) : toInt(lama.jumlah);
    if (Number.isNaN(jumlah) || jumlah < 1) {
      return fail(res, "Validasi gagal", 422, { jumlah: "Jumlah minimal 1" });
    }
    const idUnit = toInt(d.unit_id ?? d.id_unit ?? lama.id_unit);
    const idPelanggan = toInt(d.pelanggan_id ?? d.id_pelanggan ?? lama.id_pelanggan);
    const tglSewa = d.tanggal_sewa ?? toDateStr(lama.tanggal_sewa);
    const tglKembali =
      d.tanggal_rencana_kembali ?? d.tanggal_kembali_rencana ?? toDateStr(lama.tanggal_kembali_rencana);
    if (!isDateStr(tglSewa) || !isDateStr(tglKembali)) {
      return fail(res, "Format tanggal harus YYYY-MM-DD", 422);
    }
    if (tglKembali < tglSewa) {
      return fail(res, "Tanggal rencana kembali tidak boleh sebelum tanggal sewa", 422);
    }
    const statusBaru = d.status ?? lama.status;
    if (!STATUS.includes(statusBaru)) return fail(res, "Status tidak valid", 422);

    await db.sequelize.transaction(async (t) => {
      const unit = await stokService.getUnit(idUnit, t);
      if (!unit) httpError(404, "Unit alat tidak ditemukan");
      const pelanggan = await db.Pelanggan.findByPk(idPelanggan, { transaction: t });
      if (!pelanggan) httpError(404, "Pelanggan tidak ditemukan");

      const total = toFloat(unit.harga_per_hari) * jumlah * hariSewa(tglSewa, tglKembali);
      await stokService.reallocate(lama, idUnit, statusBaru, jumlah, t);
      await lama.update(
        {
          id_pelanggan: idPelanggan,
          id_unit: idUnit,
          jumlah,
          tanggal_sewa: tglSewa,
          tanggal_kembali_rencana: tglKembali,
          total_biaya: total,
          status: statusBaru,
        },
        { transaction: t }
      );
    });
    return ok(res, await findTrxFormatted(id), "Data berhasil diperbarui");
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    const id = parseId(req);
    const lama = id === null ? null : await db.Transaksi.findByPk(id);
    if (!lama) return fail(res, "Transaksi tidak ditemukan", 404);
    const kembali = await db.Pengembalian.findOne({
      where: { id_transaksi: id },
      attributes: ["id_pengembalian"],
    });
    if (kembali) {
      return fail(res, "Transaksi sudah dikembalikan, tidak dapat dihapus", 409);
    }
    await db.sequelize.transaction(async (t) => {
      const qty = stokService.allocQty(lama.status, lama.jumlah);
      if (qty > 0) await stokService.release(lama.id_unit, qty, t);
      await lama.destroy({ transaction: t });
    });
    return noContent(res);
  } catch (err) {
    return next(err);
  }
}

// PATCH /transaksi/:id/status
async function updateStatus(req, res, next) {
  try {
    const id = parseId(req);
    const lama = id === null ? null : await db.Transaksi.findByPk(id);
    if (!lama) return fail(res, "Transaksi tidak ditemukan", 404);
    const status = (req.body || {}).status ?? null;
    if (!STATUS.includes(status)) return fail(res, "Status tidak valid", 422);

    await db.sequelize.transaction(async (t) => {
      if (lama.status !== status) {
        await stokService.reallocate(lama, lama.id_unit, status, lama.jumlah, t);
        await lama.update({ status }, { transaction: t });
      }
    });
    return ok(res, { id, status }, "Status diperbarui");
  } catch (err) {
    return next(err);
  }
}

// GET /pelanggan/:id/transaksi — bentuk baris mengikuti pelanggan-transaksi.php.
async function pelangganTransaksi(req, res, next) {
  try {
    const id = parseId(req);
    const pelanggan = id === null ? null : await db.Pelanggan.findByPk(id);
    if (!pelanggan) return fail(res, "Pelanggan tidak ditemukan", 404);

    const { page, limit, offset } = halaman(req.query);
    const { count, rows } = await db.Transaksi.findAndCountAll({
      where: { id_pelanggan: id },
      order: [["id_transaksi", "DESC"]],
      limit,
      offset,
    });
    const data = await Promise.all(
      rows.map(async (row) => {
        const t = row.get({ plain: true });
        return {
          id: t.id_transaksi,
          pelanggan_id: t.id_pelanggan,
          unit_id: t.id_unit,
          jumlah: toInt(t.jumlah),
          tanggal_sewa: toDateStr(t.tanggal_sewa),
          tanggal_rencana_kembali: toDateStr(t.tanggal_kembali_rencana),
          total_biaya: toFloat(t.total_biaya),
          status: await statusEfektif(db.Transaksi, db.Pengembalian, t),
          kode: kodeTrx(t.id_transaksi),
        };
      })
    );
    return okMeta(res, data, { page, limit, total: count });
  } catch (err) {
    return next(err);
  }
}

// GET /transaksi/:id/struk — PDF satu halaman seperti versi PHP.
async function struk(req, res, next) {
  try {
    const id = parseId(req);
    const row = id === null ? null : await db.Transaksi.findByPk(id, { include: INCLUDE_TRX });
    if (!row) return fail(res, "Transaksi tidak ditemukan", 404);
    const data = await formatTrx(row);
    const pdf = generatePdf("Struk Penyewaan SewaTenda", [
      `Kode: ${data.kode}`,
      `Pelanggan: ${data.pelanggan.nama ?? "-"}`,
      `Unit: ${data.unit.nama ?? "-"}`,
      `Jumlah: ${data.jumlah}`,
      `Tanggal sewa: ${data.tanggal_sewa}`,
      `Rencana kembali: ${data.tanggal_rencana_kembali}`,
      `Total biaya: ${formatRupiah(data.total_biaya)}`,
      `Status: ${data.status}`,
    ]);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="document.pdf"');
    return res.send(pdf);
  } catch (err) {
    return next(err);
  }
}

// Dipakai unit test cepat untuk memastikan rumus hari sewa tidak berubah.
module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
  updateStatus,
  pelangganTransaksi,
  struk,
  formatTrx,
  _hariSewa: hariSewa,
  _hitungDenda: hitungDenda,
};
