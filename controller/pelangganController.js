const db = require("../models");
const { ok, okMeta, fail, noContent, requiredFields, halaman, cari } = require("../utils/response");
const { like, parseId, pickPresent } = require("../utils/query");
const { Op } = require("sequelize");

function formatPelanggan(row) {
  const p = row.get ? row.get({ plain: true }) : row;
  return {
    id: p.id_pelanggan,
    nama: p.nama,
    no_telepon: p.no_telepon,
    alamat: p.alamat,
    catatan: p.catatan,
  };
}

async function getAll(req, res, next) {
  try {
    const keyword = cari(req.query);
    const where = keyword
      ? {
          [Op.or]: [
            { nama: like(keyword) },
            { no_telepon: like(keyword) },
            { alamat: like(keyword) },
          ],
        }
      : {};
    const { page, limit, offset } = halaman(req.query);
    const { count, rows } = await db.Pelanggan.findAndCountAll({
      where,
      order: [["id_pelanggan", "ASC"]],
      limit,
      offset,
    });
    return okMeta(res, rows.map(formatPelanggan), { page, limit, total: count });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const id = parseId(req);
    const row = id === null ? null : await db.Pelanggan.findByPk(id);
    if (!row) return fail(res, "Data tidak ditemukan", 404);
    return ok(res, formatPelanggan(row));
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const d = req.body || {};
    if (requiredFields(res, d, ["nama", "no_telepon"])) return;
    const row = await db.Pelanggan.create({
      nama: d.nama,
      no_telepon: d.no_telepon,
      alamat: d.alamat ?? null,
      catatan: d.catatan ?? null,
    });
    return ok(res, formatPelanggan(row), "Data berhasil ditambahkan", 201);
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const id = parseId(req);
    const row = id === null ? null : await db.Pelanggan.findByPk(id);
    if (!row) return fail(res, "Data tidak ditemukan", 404);
    const fields = pickPresent(req.body || {}, ["nama", "no_telepon", "alamat", "catatan"]);
    if (Object.keys(fields).length === 0) {
      return fail(res, "Tidak ada data yang diubah", 400);
    }
    await row.update(fields);
    return ok(res, formatPelanggan(row), "Data berhasil diperbarui");
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    const id = parseId(req);
    const row = id === null ? null : await db.Pelanggan.findByPk(id);
    if (!row) return fail(res, "Data tidak ditemukan", 404);
    const trx = await db.Transaksi.count({ where: { id_pelanggan: id } });
    if (trx > 0) {
      return fail(res, "Pelanggan masih punya transaksi, tidak dapat dihapus", 409);
    }
    await row.destroy();
    return noContent(res);
  } catch (err) {
    return next(err);
  }
}

module.exports = { getAll, getById, create, update, remove, formatPelanggan };
