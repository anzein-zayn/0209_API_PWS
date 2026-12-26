const db = require("../models");
const { ok, okMeta, fail, noContent, requiredFields, halaman, cari } = require("../utils/response");
const { like, parseId, pickPresent } = require("../utils/query");
const { Op } = require("sequelize");
const { toInt } = require("../utils/business");

async function formatKategori(row) {
  const plain = row.get ? row.get({ plain: true }) : row;
  const jumlah_unit = await db.UnitAlat.count({
    where: { id_kategori: plain.id_kategori },
  });
  return {
    id: plain.id_kategori,
    nama: plain.nama,
    deskripsi: plain.deskripsi,
    ikon: plain.ikon,
    aktif: toInt(plain.aktif, 1),
    jumlah_unit,
  };
}

function searchWhere(keyword) {
  if (!keyword) return {};
  return {
    [Op.or]: [{ nama: like(keyword) }, { deskripsi: like(keyword) }],
  };
}

async function getAll(req, res, next) {
  try {
    const keyword = cari(req.query);
    const where = searchWhere(keyword);
    const { page, limit, offset } = halaman(req.query);
    const { count, rows } = await db.Kategori.findAndCountAll({
      where,
      order: [["id_kategori", "ASC"]],
      limit,
      offset,
    });
    const data = await Promise.all(rows.map(formatKategori));
    return okMeta(res, data, { page, limit, total: count });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const id = parseId(req);
    const row = id === null ? null : await db.Kategori.findByPk(id);
    if (!row) return fail(res, "Data tidak ditemukan", 404);
    return ok(res, await formatKategori(row));
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const d = req.body || {};
    if (requiredFields(res, d, ["nama"])) return;
    const row = await db.Kategori.create({
      nama: d.nama,
      deskripsi: d.deskripsi ?? null,
      ikon: d.ikon ?? null,
      aktif: d.aktif !== undefined ? toInt(d.aktif, 1) : 1,
    });
    return ok(res, await formatKategori(row), "Data berhasil ditambahkan", 201);
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const id = parseId(req);
    const row = id === null ? null : await db.Kategori.findByPk(id);
    if (!row) return fail(res, "Data tidak ditemukan", 404);
    const fields = pickPresent(req.body || {}, ["nama", "deskripsi", "ikon", "aktif"]);
    if (Object.keys(fields).length === 0) {
      return fail(res, "Tidak ada data yang diubah", 400);
    }
    if (fields.aktif !== undefined) fields.aktif = toInt(fields.aktif, 1);
    await row.update(fields);
    return ok(res, await formatKategori(row), "Data berhasil diperbarui");
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    const id = parseId(req);
    const row = id === null ? null : await db.Kategori.findByPk(id);
    if (!row) return fail(res, "Data tidak ditemukan", 404);
    const units = await db.UnitAlat.count({ where: { id_kategori: id } });
    if (units > 0) {
      return fail(res, "Kategori masih punya unit alat, tidak dapat dihapus", 409);
    }
    await row.destroy();
    return noContent(res);
  } catch (err) {
    return next(err);
  }
}

module.exports = { getAll, getById, create, update, remove, formatKategori };
