const db = require("../models");
const { Op } = require("sequelize");
const { ok, okMeta, fail, noContent, halaman, cari, param } = require("../utils/response");
const { like, parseId } = require("../utils/query");
const { toInt, toFloat } = require("../utils/business");
const storageService = require("../services/storageService");

const KONDISI = ["baik", "rusak_ringan", "rusak_berat"];

function formatUnit(row) {
  const u = row.get ? row.get({ plain: true }) : row;
  return {
    id: u.id_unit,
    kategori_id: u.id_kategori,
    nama: u.nama_unit,
    stok: toInt(u.stok),
    kondisi: u.kondisi,
    harga_sewa: toFloat(u.harga_per_hari),
    gambar_url: u.gambar_url ?? null,
    kategori: u.kategori
      ? { id: u.kategori.id_kategori, nama: u.kategori.nama }
      : { id: u.id_kategori, nama: null },
  };
}

const INCLUDE_KATEGORI = {
  model: db.Kategori,
  as: "kategori",
  attributes: ["id_kategori", "nama"],
};

async function findUnitFormatted(id) {
  const row = await db.UnitAlat.findByPk(id, { include: [INCLUDE_KATEGORI] });
  return row ? formatUnit(row) : null;
}

async function getAll(req, res, next) {
  try {
    const keyword = cari(req.query);
    const where = {};
    const and = [];
    if (keyword) {
      and.push({
        [Op.or]: [{ nama_unit: like(keyword) }, { kondisi: like(keyword) }],
      });
    }
    const kid = param(req.query, "kategori_id", "kategori");
    if (kid !== null) and.push({ id_kategori: toInt(kid) });
    const kondisi = param(req.query, "kondisi");
    if (kondisi !== null) and.push({ kondisi });
    if (and.length) where[Op.and] = and;

    const { page, limit, offset } = halaman(req.query);
    const { count, rows } = await db.UnitAlat.findAndCountAll({
      where,
      include: [INCLUDE_KATEGORI],
      order: [["id_unit", "ASC"]],
      limit,
      offset,
    });
    return okMeta(res, rows.map(formatUnit), { page, limit, total: count });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const id = parseId(req);
    const data = id === null ? null : await findUnitFormatted(id);
    if (!data) return fail(res, "Data tidak ditemukan", 404);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

function extractUnitInput(d) {
  return {
    id_kategori: d.kategori_id ?? d.id_kategori,
    nama_unit: d.nama ?? d.nama_unit,
    stok: d.stok,
    kondisi: d.kondisi,
    harga_per_hari: d.harga_sewa ?? d.harga_per_hari,
    gambar_url: d.gambar_url ?? null,
  };
}

async function create(req, res, next) {
  try {
    const d = req.body || {};
    const input = extractUnitInput(d);
    if (
      !input.id_kategori ||
      !input.nama_unit ||
      input.stok === undefined ||
      input.kondisi === undefined ||
      input.harga_per_hari === undefined ||
      input.harga_per_hari === null
    ) {
      return fail(res, "Validasi gagal", 422, {
        field: "kategori_id, nama, stok, kondisi, harga_sewa wajib diisi",
      });
    }
    if (!KONDISI.includes(input.kondisi)) {
      return fail(res, "Validasi gagal", 422, { kondisi: "Kondisi tidak valid" });
    }
    const stok = toInt(input.stok, NaN);
    if (Number.isNaN(stok) || stok < 0) {
      return fail(res, "Validasi gagal", 422, { stok: "Stok tidak boleh negatif" });
    }
    const harga = toFloat(input.harga_per_hari, NaN);
    if (Number.isNaN(harga) || harga < 0) {
      return fail(res, "Validasi gagal", 422, { harga_sewa: "Harga tidak valid" });
    }
    const kategori = await db.Kategori.findByPk(toInt(input.id_kategori));
    if (!kategori) return fail(res, "Kategori tidak ditemukan", 404);

    // Upload gambar (multipart) setelah validasi, sebelum insert.
    let gambarUrl = input.gambar_url;
    if (req.file) {
      const uploaded = await storageService.uploadUnitImage(req.file);
      gambarUrl = uploaded.url;
    }

    const row = await db.UnitAlat.create({
      id_kategori: toInt(input.id_kategori),
      nama_unit: input.nama_unit,
      stok,
      kondisi: input.kondisi,
      harga_per_hari: harga,
      gambar_url: gambarUrl,
    });
    return ok(res, await findUnitFormatted(row.id_unit), "Data berhasil ditambahkan", 201);
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const id = parseId(req);
    const row = id === null ? null : await db.UnitAlat.findByPk(id);
    if (!row) return fail(res, "Data tidak ditemukan", 404);

    const d = req.body || {};
    const fields = {};
    const has = (k) => Object.prototype.hasOwnProperty.call(d, k);
    if (has("kategori_id") || has("id_kategori")) fields.id_kategori = toInt(d.kategori_id ?? d.id_kategori);
    if (has("nama") || has("nama_unit")) fields.nama_unit = d.nama ?? d.nama_unit;
    if (has("stok")) {
      fields.stok = toInt(d.stok, NaN);
      if (Number.isNaN(fields.stok) || fields.stok < 0) {
        return fail(res, "Validasi gagal", 422, { stok: "Stok tidak boleh negatif" });
      }
    }
    if (has("kondisi")) {
      if (!KONDISI.includes(d.kondisi)) {
        return fail(res, "Validasi gagal", 422, { kondisi: "Kondisi tidak valid" });
      }
      fields.kondisi = d.kondisi;
    }
    if (has("harga_sewa") || has("harga_per_hari")) {
      fields.harga_per_hari = toFloat(d.harga_sewa ?? d.harga_per_hari, NaN);
      if (Number.isNaN(fields.harga_per_hari) || fields.harga_per_hari < 0) {
        return fail(res, "Validasi gagal", 422, { harga_sewa: "Harga tidak valid" });
      }
    }
    if (has("gambar_url")) fields.gambar_url = d.gambar_url;

    if (Object.keys(fields).length === 0 && !req.file) {
      return fail(res, "Tidak ada data yang diubah", 400);
    }
    if (fields.id_kategori !== undefined) {
      const kategori = await db.Kategori.findByPk(fields.id_kategori);
      if (!kategori) return fail(res, "Kategori tidak ditemukan", 404);
    }
    const oldGambarUrl = row.gambar_url;
    if (req.file) {
      const uploaded = await storageService.uploadUnitImage(req.file);
      fields.gambar_url = uploaded.url;
    }
    await row.update(fields);
    if (req.file && oldGambarUrl && oldGambarUrl !== fields.gambar_url) {
      await storageService.deleteByUrl(oldGambarUrl);
    }
    return ok(res, await findUnitFormatted(id), "Data berhasil diperbarui");
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    const id = parseId(req);
    const row = id === null ? null : await db.UnitAlat.findByPk(id);
    if (!row) return fail(res, "Data tidak ditemukan", 404);
    const trx = await db.Transaksi.count({ where: { id_unit: id } });
    if (trx > 0) {
      return fail(res, "Unit masih terikat transaksi, tidak dapat dihapus", 409);
    }
    const gambarUrl = row.gambar_url;
    await row.destroy();
    if (gambarUrl) await storageService.deleteByUrl(gambarUrl);
    return noContent(res);
  } catch (err) {
    return next(err);
  }
}

// PATCH /unit-alat/:id/stok (unit-alat-stok.php): body {delta} atau {stok}.
async function updateStok(req, res, next) {
  try {
    const id = parseId(req);
    const row = id === null ? null : await db.UnitAlat.findByPk(id);
    if (!row) return fail(res, "Data tidak ditemukan", 404);
    const d = req.body || {};
    let baru;
    if (d.delta !== undefined) {
      baru = toInt(row.stok) + toInt(d.delta);
    } else if (d.stok !== undefined) {
      baru = toInt(d.stok);
    } else {
      return fail(res, "delta atau stok wajib diisi", 422);
    }
    if (baru < 0) return fail(res, "Stok tidak boleh negatif", 409);
    await row.update({ stok: baru });
    return ok(res, await findUnitFormatted(id), "Stok diperbarui");
  } catch (err) {
    return next(err);
  }
}

module.exports = { getAll, getById, create, update, remove, updateStok, formatUnit };
