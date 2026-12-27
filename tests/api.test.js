// Pengujian integrasi HTTP terhadap aplikasi dengan database sqlite in-memory
// (NODE_ENV=test). Menguji kontrak /v1, auth+role, CRUDS, stok, denda, laporan.
process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret";

const assert = require("node:assert/strict");
const { test, before, after } = require("node:test");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const db = require("../models");
const app = require("../index");

// Kosongkan setelah require: config memuat .env asli (bila ada) lewat dotenv,
// dan skenario upload test harus melihat storage sebagai belum dikonfigurasi.
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

let server;
let base;
const S = {};
const uniq = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function fmtDate(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

async function call(method, path, { token, body } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(base + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers, res };
}

async function login(email, password) {
  const r = await call("POST", "/v1/auth/login", { body: { email, password } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json.data;
}

async function makeKategori() {
  const r = await call("POST", "/v1/kategori", {
    token: S.adminToken,
    body: { nama: `Kat-${uniq()}` },
  });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.data;
}

async function makeUnit(kategoriId, { stok = 10, harga = 10000 } = {}) {
  const r = await call("POST", "/v1/unit-alat", {
    token: S.adminToken,
    body: {
      kategori_id: kategoriId,
      nama: `Unit-${uniq()}`,
      stok,
      kondisi: "baik",
      harga_sewa: harga,
    },
  });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.data;
}

async function makePelanggan() {
  const r = await call("POST", "/v1/pelanggan", {
    token: S.adminToken,
    body: { nama: `Pel-${uniq()}`, no_telepon: `08-${uniq()}` },
  });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.data;
}

async function makeTransaksi({ pelangganId, unitId, jumlah = 1, sewa = 0, kembali = 2 }) {
  const r = await call("POST", "/v1/transaksi", {
    token: S.adminToken,
    body: {
      pelanggan_id: pelangganId,
      unit_id: unitId,
      jumlah,
      tanggal_sewa: fmtDate(sewa),
      tanggal_rencana_kembali: fmtDate(kembali),
    },
  });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.data;
}

async function getUnit(id) {
  const r = await call("GET", `/v1/unit-alat/${id}`, { token: S.adminToken });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json.data;
}

before(async () => {
  await db.sequelize.sync({ force: true });
  const hash = await bcrypt.hash("admin12345", 10);
  await db.User.create({
    nama: "Admin Test",
    email: "admin@sewatenda.id",
    password: hash,
    role: "admin",
    aktif: 1,
  });
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await db.sequelize.close();
});

test("API SewaTenda kontrak /v1 end-to-end", async (t) => {
  await t.test("health dan dokumentasi swagger", async () => {
    const h = await call("GET", "/v1/health");
    assert.equal(h.status, 200);
    assert.deepEqual(h.json, { success: true, data: { status: "ok" } });

    const docs = await fetch(base + "/api-docs");
    assert.equal(docs.status, 200);
    assert.match(await docs.text(), /SwaggerUIBundle/);

    const specRes = await fetch(base + "/openapi.json");
    assert.equal(specRes.status, 200);
    const spec = await specRes.json();
    assert.equal(spec.openapi, "3.0.3");
    assert.equal(spec.servers[0].url, "/v1");
    const ops = Object.entries(spec.paths).flatMap(([p, po]) => Object.keys(po).map((m) => `${m} ${p}`));
    assert.equal(ops.length, 38, ops.join(", "));
    assert.deepEqual(spec.paths["/auth/login"].post.security, []);
    // Operasi tanpa security eksplisit mewarisi security global bearerAuth.
    assert.deepEqual(
      spec.paths["/kategori"].get.security ?? spec.security,
      [{ bearerAuth: [] }]
    );
    const verifyRefs = (v) => {
      if (!v || typeof v !== "object") return;
      if (v.$ref) {
        const parts = v.$ref.split("/").filter(Boolean);
        assert.equal(parts[0], "#");
        assert.equal(parts[1], "components");
        assert.ok(spec.components[parts[2]]?.[parts[3]], v.$ref);
      }
      for (const child of Object.values(v)) verifyRefs(child);
    };
    verifyRefs(spec);

    const cors = await fetch(base + "/v1/kategori", { method: "OPTIONS" });
    assert.equal(cors.status, 204);
    assert.match(cors.headers.get("access-control-allow-methods") || "", /PATCH/);
  });

  await t.test("register: validasi, password minimal, role dipaksa staf, duplikat", async () => {
    let r = await call("POST", "/v1/auth/register", { body: {} });
    assert.equal(r.status, 422);
    assert.equal(r.json.message, "Validasi gagal");
    assert.equal(r.json.errors.nama, "nama wajib diisi");

    r = await call("POST", "/v1/auth/register", {
      body: { nama: "X", email: "x@test.id", password: "pendek" },
    });
    assert.equal(r.status, 422);
    assert.equal(r.json.errors.password, "Minimal 8 karakter");

    const email = `staf-${uniq()}@test.id`;
    r = await call("POST", "/v1/auth/register", {
      body: { nama: "Staf Test", email, password: "password123", role: "admin" },
    });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.deepEqual(Object.keys(r.json.data).sort(), ["email", "id", "nama"]);

    r = await call("POST", "/v1/auth/register", {
      body: { nama: "Lagi", email, password: "password123" },
    });
    assert.equal(r.status, 409);

    const loginStaf = await login(email, "password123");
    assert.equal(loginStaf.user.role, "staf"); // role admin dari body diabaikan
    S.stafToken = loginStaf.access_token;
    S.stafRefresh = loginStaf.refresh_token;
    S.stafEmail = email;
  });

  await t.test("login admin, hash refresh token, dan rotasi refresh", async () => {
    let r = await call("POST", "/v1/auth/login", {
      body: { email: "admin@sewatenda.id", password: "salah-password" },
    });
    assert.equal(r.status, 401);
    assert.equal(r.json.message, "Email atau password salah");

    const pair = await login("admin@sewatenda.id", "admin12345");
    S.adminToken = pair.access_token;
    S.adminRefresh = pair.refresh_token;
    assert.equal(pair.token_type, "Bearer");
    assert.equal(pair.user.role, "admin");
    assert.ok(pair.expires_in > 0 && pair.expires_in <= 900);

    const stored = await db.RefreshToken.findOne({
      where: { token_hash: crypto.createHash("sha256").update(pair.refresh_token).digest("hex") },
    });
    assert.ok(stored, "hash refresh token harus tersimpan");
    const plain = await db.RefreshToken.findOne({ where: { token_hash: pair.refresh_token } });
    assert.equal(plain, null, "refresh token polos tidak boleh tersimpan");

    const me = await call("GET", "/v1/auth/me", { token: S.adminToken });
    assert.equal(me.status, 200);
    assert.equal(me.json.data.role, "admin");
    assert.equal(me.json.data.aktif, 1);

    // Rotasi: refresh lama menjadi tidak berlaku, pasangan baru berlaku.
    const rotated = await call("POST", "/v1/auth/refresh", {
      body: { refresh_token: pair.refresh_token },
    });
    assert.equal(rotated.status, 200, JSON.stringify(rotated.json));
    assert.ok(rotated.json.data.refresh_token);
    assert.notEqual(rotated.json.data.refresh_token, pair.refresh_token);
    S.adminToken = rotated.json.data.access_token;
    S.adminRefresh = rotated.json.data.refresh_token;

    const reuse = await call("POST", "/v1/auth/refresh", {
      body: { refresh_token: pair.refresh_token },
    });
    assert.equal(reuse.status, 401);

    const missing = await call("POST", "/v1/auth/refresh", { body: {} });
    assert.equal(missing.status, 400);
  });

  await t.test("tanpa token dan token invalid ditolak", async () => {
    const noTok = await call("GET", "/v1/kategori");
    assert.equal(noTok.status, 401);
    assert.equal(noTok.json.message, "Token tidak ada");
    const badTok = await call("GET", "/v1/kategori", { token: "bukan-token" });
    assert.equal(badTok.status, 401);
    assert.equal(badTok.json.message, "Token tidak valid");
  });

  await t.test("kategori CRUDS dan guard hapus", async () => {
    const forbidden = await call("POST", "/v1/kategori", {
      token: S.stafToken,
      body: { nama: "Dilarang" },
    });
    assert.equal(forbidden.status, 403);

    const kat = await makeKategori();
    assert.equal(kat.jumlah_unit, 0);
    assert.equal(kat.aktif, 1);

    const list = await call("GET", `/v1/kategori?q=${encodeURIComponent(kat.nama)}`, {
      token: S.stafToken,
    });
    assert.equal(list.status, 200);
    assert.equal(list.json.meta.total, 1);
    assert.equal(list.json.data[0].id, kat.id);

    const upd = await call("PUT", `/v1/kategori/${kat.id}`, {
      token: S.adminToken,
      body: { deskripsi: "Baru" },
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.json.data.deskripsi, "Baru");

    const unit = await makeUnit(kat.id);
    const delBlocked = await call("DELETE", `/v1/kategori/${kat.id}`, { token: S.adminToken });
    assert.equal(delBlocked.status, 409);

    const delStaf = await call("DELETE", `/v1/kategori/${kat.id}`, { token: S.stafToken });
    assert.equal(delStaf.status, 403);

    const delUnit = await call("DELETE", `/v1/unit-alat/${unit.id}`, { token: S.adminToken });
    assert.equal(delUnit.status, 204);
    const delKat = await call("DELETE", `/v1/kategori/${kat.id}`, { token: S.adminToken });
    assert.equal(delKat.status, 204);
    const gone = await call("GET", `/v1/kategori/${kat.id}`, { token: S.adminToken });
    assert.equal(gone.status, 404);
  });

  await t.test("unit alat CRUD, filter, dan PATCH stok", async () => {
    const kat = await makeKategori();
    const missing = await call("POST", "/v1/unit-alat", {
      token: S.adminToken,
      body: { kategori_id: kat.id },
    });
    assert.equal(missing.status, 422);

    const notFound = await call("POST", "/v1/unit-alat", {
      token: S.adminToken,
      body: { kategori_id: 999999, nama: "X", stok: 1, kondisi: "baik", harga_sewa: 1000 },
    });
    assert.equal(notFound.status, 404);

    const badKondisi = await call("POST", "/v1/unit-alat", {
      token: S.adminToken,
      body: { kategori_id: kat.id, nama: "X", stok: 1, kondisi: "hancur", harga_sewa: 1000 },
    });
    assert.equal(badKondisi.status, 422);

    const unit = await makeUnit(kat.id, { stok: 10, harga: 15000 });
    assert.equal(unit.kategori.id, kat.id);
    assert.equal(unit.gambar_url, null);
    assert.equal(unit.harga_sewa, 15000);

    const filtered = await call("GET", `/v1/unit-alat?kategori_id=${kat.id}&q=${encodeURIComponent(unit.nama)}`, {
      token: S.stafToken,
    });
    assert.equal(filtered.json.meta.total, 1);

    const plus = await call("PATCH", `/v1/unit-alat/${unit.id}/stok`, {
      token: S.stafToken,
      body: { delta: 5 },
    });
    assert.equal(plus.status, 200);
    assert.equal(plus.json.data.stok, 15);

    const neg = await call("PATCH", `/v1/unit-alat/${unit.id}/stok`, {
      token: S.adminToken,
      body: { delta: -99 },
    });
    assert.equal(neg.status, 409);

    const abs = await call("PATCH", `/v1/unit-alat/${unit.id}/stok`, {
      token: S.adminToken,
      body: { stok: 7 },
    });
    assert.equal(abs.json.data.stok, 7);

    const neither = await call("PATCH", `/v1/unit-alat/${unit.id}/stok`, {
      token: S.adminToken,
      body: {},
    });
    assert.equal(neither.status, 422);

    const upd = await call("PUT", `/v1/unit-alat/${unit.id}`, {
      token: S.adminToken,
      body: { harga_sewa: 20000 },
    });
    assert.equal(upd.json.data.harga_sewa, 20000);
    S.unitStokTest = unit;
  });

  await t.test("upload gambar: tipe invalid 400, storage belum dikonfigurasi 503", async () => {
    const kat = await makeKategori();
    const namaUnik = `Upload-${uniq()}`;
    async function postUpload(file) {
      const form = new FormData();
      form.set("kategori_id", String(kat.id));
      form.set("nama", namaUnik);
      form.set("stok", "1");
      form.set("kondisi", "baik");
      form.set("harga_sewa", "1000");
      if (file) form.set("gambar", file);
      const res = await fetch(base + "/v1/unit-alat", {
        method: "POST",
        headers: { Authorization: `Bearer ${S.adminToken}` },
        body: form,
      });
      return { status: res.status, json: await res.json().catch(() => null) };
    }

    const badType = await postUpload(new Blob(["halo"], { type: "text/plain" }));
    assert.equal(badType.status, 400, JSON.stringify(badType.json));

    const png = await postUpload(
      new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" })
    );
    assert.equal(png.status, 503, JSON.stringify(png.json));

    const list = await call("GET", `/v1/unit-alat?q=${encodeURIComponent(namaUnik)}`, {
      token: S.adminToken,
    });
    assert.equal(list.json.meta.total, 0);
  });

  await t.test("pelanggan CRUD dan pencarian", async () => {
    const missing = await call("POST", "/v1/pelanggan", {
      token: S.adminToken,
      body: { nama: "Tanpa Telepon" },
    });
    assert.equal(missing.status, 422);

    const pel = await makePelanggan();
    const found = await call("GET", `/v1/pelanggan?q=${encodeURIComponent(pel.no_telepon)}`, {
      token: S.stafToken,
    });
    assert.equal(found.json.meta.total, 1);

    const upd = await call("PUT", `/v1/pelanggan/${pel.id}`, {
      token: S.stafToken,
      body: { alamat: "Jl. Baru No. 1" },
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.json.data.alamat, "Jl. Baru No. 1");

    const del = await call("DELETE", `/v1/pelanggan/${pel.id}`, { token: S.adminToken });
    assert.equal(del.status, 204);
  });

  await t.test("transaksi: total, stok berkurang, dan validasi", async () => {
    const kat = await makeKategori();
    const unit = await makeUnit(kat.id, { stok: 10, harga: 10000 });
    const pel = await makePelanggan();
    S.trxUnit = unit;
    S.trxPelanggan = pel;

    const badOrder = await call("POST", "/v1/transaksi", {
      token: S.adminToken,
      body: {
        pelanggan_id: pel.id,
        unit_id: unit.id,
        jumlah: 1,
        tanggal_sewa: fmtDate(2),
        tanggal_rencana_kembali: fmtDate(0),
      },
    });
    assert.equal(badOrder.status, 422);

    const kurang = await call("POST", "/v1/transaksi", {
      token: S.adminToken,
      body: {
        pelanggan_id: pel.id,
        unit_id: unit.id,
        jumlah: 99,
        tanggal_sewa: fmtDate(0),
        tanggal_rencana_kembali: fmtDate(1),
      },
    });
    assert.equal(kurang.status, 409);

    const pelNotFound = await call("POST", "/v1/transaksi", {
      token: S.adminToken,
      body: {
        pelanggan_id: 999999,
        unit_id: unit.id,
        jumlah: 1,
        tanggal_sewa: fmtDate(0),
        tanggal_rencana_kembali: fmtDate(1),
      },
    });
    assert.equal(pelNotFound.status, 404);

    // sewa hari ini kembali +2 hari: hari_sewa = 2 + 1 = 3; total = 10000*2*3.
    const trx = await makeTransaksi({ pelangganId: pel.id, unitId: unit.id, jumlah: 2, sewa: 0, kembali: 2 });
    assert.equal(trx.total_biaya, 60000);
    assert.match(trx.kode, /^TRX-\d{6}$/);
    assert.equal(trx.pelanggan.nama, pel.nama);
    assert.equal((await getUnit(unit.id)).stok, 8);
    S.trxUtama = trx;
  });

  await t.test("transaksi lampau menjadi terlambat secara efektif", async () => {
    const trx = await makeTransaksi({
      pelangganId: S.trxPelanggan.id,
      unitId: S.trxUnit.id,
      jumlah: 1,
      sewa: -3,
      kembali: -1,
    });
    const detail = await call("GET", `/v1/transaksi/${trx.id}`, { token: S.adminToken });
    assert.equal(detail.json.data.status, "terlambat");
    const row = await db.Transaksi.findByPk(trx.id);
    assert.equal(row.status, "terlambat");
    S.trxTerlambat = trx;
  });

  await t.test("PUT transaksi mengalokasikan ulang stok antar-unit", async () => {
    const kat = await makeKategori();
    const unitA = await makeUnit(kat.id, { stok: 10, harga: 10000 });
    const unitB = await makeUnit(kat.id, { stok: 5, harga: 20000 });
    const pel = await makePelanggan();
    const trx = await makeTransaksi({ pelangganId: pel.id, unitId: unitA.id, jumlah: 2 });
    assert.equal((await getUnit(unitA.id)).stok, 8);

    const upd = await call("PUT", `/v1/transaksi/${trx.id}`, {
      token: S.adminToken,
      body: { unit_id: unitB.id, jumlah: 3 },
    });
    assert.equal(upd.status, 200, JSON.stringify(upd.json));
    assert.equal((await getUnit(unitA.id)).stok, 10);
    assert.equal((await getUnit(unitB.id)).stok, 2);
    assert.equal(upd.json.data.total_biaya, 20000 * 3 * 3);

    const badStatus = await call("PUT", `/v1/transaksi/${trx.id}`, {
      token: S.adminToken,
      body: { status: "aneh" },
    });
    assert.equal(badStatus.status, 422);
  });

  await t.test("PATCH status transaksi mengatur stok", async () => {
    const trx = await makeTransaksi({
      pelangganId: S.trxPelanggan.id,
      unitId: S.trxUnit.id,
      jumlah: 2,
    });
    const beforeStok = (await getUnit(S.trxUnit.id)).stok;

    const bad = await call("PATCH", `/v1/transaksi/${trx.id}/status`, {
      token: S.adminToken,
      body: { status: "terbang" },
    });
    assert.equal(bad.status, 422);

    const done = await call("PATCH", `/v1/transaksi/${trx.id}/status`, {
      token: S.stafToken,
      body: { status: "dikembalikan" },
    });
    assert.equal(done.status, 200);
    assert.equal((await getUnit(S.trxUnit.id)).stok, beforeStok + 2);

    const back = await call("PATCH", `/v1/transaksi/${trx.id}/status`, {
      token: S.adminToken,
      body: { status: "disewa" },
    });
    assert.equal(back.status, 200);
    assert.equal((await getUnit(S.trxUnit.id)).stok, beforeStok);
  });

  await t.test("riwayat transaksi pelanggan", async () => {
    const r = await call("GET", `/v1/pelanggan/${S.trxPelanggan.id}/transaksi`, {
      token: S.stafToken,
    });
    assert.equal(r.status, 200);
    assert.ok(r.json.meta.total >= 2);
    const first = r.json.data[0];
    assert.equal(first.pelanggan_id, S.trxPelanggan.id);
    assert.ok(first.tanggal_rencana_kembali);
    assert.match(first.kode, /^TRX-/);

    const notFound = await call("GET", "/v1/pelanggan/999999/transaksi", { token: S.adminToken });
    assert.equal(notFound.status, 404);
  });

  await t.test("pengembalian: hitung denda mengikuti rumus PHP, stok kembali", async () => {
    const kat = await makeKategori();
    const unit = await makeUnit(kat.id, { stok: 10, harga: 10000 });
    const pel = await makePelanggan();
    const trx = await makeTransaksi({
      pelangganId: pel.id,
      unitId: unit.id,
      jumlah: 2,
      sewa: -5,
      kembali: -2,
    });
    assert.equal((await getUnit(unit.id)).stok, 8);

    const ret = await call("POST", "/v1/pengembalian", {
      token: S.stafToken,
      body: { transaksi_id: trx.id, tanggal_aktual: fmtDate(0) },
    });
    assert.equal(ret.status, 201, JSON.stringify(ret.json));
    // denda PHP: 2 hari * 10000 * 20% = 4000 (tanpa kali jumlah — paritas PHP).
    assert.equal(ret.json.data.terlambat_hari, 2);
    assert.equal(ret.json.data.denda, 4000);
    assert.equal(ret.json.data.pelanggan_nama, pel.nama);
    assert.equal((await getUnit(unit.id)).stok, 10);
    S.kembali = ret.json.data;
    S.kembaliUnit = unit;
    S.kembaliTrx = trx;

    const again = await call("POST", "/v1/pengembalian", {
      token: S.adminToken,
      body: { transaksi_id: trx.id, tanggal_aktual: fmtDate(0) },
    });
    assert.equal(again.status, 409);
  });

  await t.test("pengembalian PUT, PATCH denda, dan guard DELETE", async () => {
    const upd = await call("PUT", `/v1/pengembalian/${S.kembali.id}`, {
      token: S.adminToken,
      body: { tanggal_aktual: fmtDate(-1) },
    });
    assert.equal(upd.status, 200, JSON.stringify(upd.json));
    assert.equal(upd.json.data.terlambat_hari, 1);
    assert.equal(upd.json.data.denda, 2000);

    const delBlocked = await call("DELETE", `/v1/pengembalian/${S.kembali.id}`, {
      token: S.adminToken,
    });
    assert.equal(delBlocked.status, 409);

    const badDenda = await call("PATCH", `/v1/pengembalian/${S.kembali.id}/denda`, {
      token: S.adminToken,
      body: { status_denda: "gratis" },
    });
    assert.equal(badDenda.status, 422);

    const lunas = await call("PATCH", `/v1/pengembalian/${S.kembali.id}/denda`, {
      token: S.stafToken,
      body: { status_denda: "lunas" },
    });
    assert.equal(lunas.status, 200);
    assert.equal(lunas.json.data.status_denda, "lunas");

    const delStaf = await call("DELETE", `/v1/pengembalian/${S.kembali.id}`, {
      token: S.stafToken,
    });
    assert.equal(delStaf.status, 403);

    const del = await call("DELETE", `/v1/pengembalian/${S.kembali.id}`, { token: S.adminToken });
    assert.equal(del.status, 204);
    // Stok ditahan kembali setelah pengembalian dihapus.
    assert.equal((await getUnit(S.kembaliUnit.id)).stok, 8);
  });

  await t.test("hapus transaksi: guard pengembalian dan kembalikan stok", async () => {
    const withReturn = await call("DELETE", `/v1/transaksi/${S.kembaliTrx.id}`, {
      token: S.adminToken,
    });
    // Pengembalian sudah dihapus di subtest sebelumnya, jadi transaksi bebas dihapus.
    assert.equal(withReturn.status, 204);

    const trx = await makeTransaksi({
      pelangganId: S.trxPelanggan.id,
      unitId: S.trxUnit.id,
      jumlah: 1,
    });
    const ret = await call("POST", "/v1/pengembalian", {
      token: S.adminToken,
      body: { transaksi_id: trx.id, tanggal_aktual: fmtDate(0) },
    });
    assert.equal(ret.status, 201);
    const blocked = await call("DELETE", `/v1/transaksi/${trx.id}`, { token: S.adminToken });
    assert.equal(blocked.status, 409);

    const delStaf = await call("DELETE", `/v1/transaksi/${S.trxUtama.id}`, { token: S.stafToken });
    assert.equal(delStaf.status, 403);
  });

  await t.test("dashboard, laporan JSON/PDF/CSV, dan struk PDF", async () => {
    const dash = await call("GET", "/v1/dashboard/summary", { token: S.stafToken });
    assert.equal(dash.status, 200, JSON.stringify(dash.json));
    assert.equal(typeof dash.json.data.total_unit, "number");
    assert.ok(dash.json.data.total_transaksi >= 1);
    assert.ok(dash.json.data.terlambat >= 1);

    const lap = await call("GET", "/v1/laporan/transaksi?format=json", { token: S.adminToken });
    assert.equal(lap.status, 200);
    assert.equal(lap.json.meta.jenis, "transaksi");
    assert.ok(lap.json.meta.total >= 1);
    assert.ok(lap.json.data[0].kode);

    const lapBad = await call("GET", "/v1/laporan/transaksi?format=word", { token: S.adminToken });
    assert.equal(lapBad.status, 422);

    const pdfRes = await fetch(base + "/v1/laporan/transaksi?format=pdf", {
      headers: { Authorization: `Bearer ${S.adminToken}` },
    });
    assert.equal(pdfRes.status, 200);
    assert.match(pdfRes.headers.get("content-type") || "", /application\/pdf/);
    assert.ok((await pdfRes.text()).startsWith("%PDF"));

    const csvRes = await fetch(base + "/v1/laporan/pengembalian?format=xlsx", {
      headers: { Authorization: `Bearer ${S.adminToken}` },
    });
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get("content-type") || "", /text\/csv/);
    assert.match(csvRes.headers.get("content-disposition") || "", /laporan-pengembalian\.csv/);
    assert.match(await csvRes.text(), /^id,/);

    const strukRes = await fetch(base + `/v1/transaksi/${S.trxUtama.id}/struk`, {
      headers: { Authorization: `Bearer ${S.adminToken}` },
    });
    assert.equal(strukRes.status, 200);
    assert.ok((await strukRes.text()).startsWith("%PDF"));

    const struk404 = await call("GET", "/v1/transaksi/999999/struk", { token: S.adminToken });
    assert.equal(struk404.status, 404);
  });

  await t.test("method salah 405 dan endpoint asing 404", async () => {
    const wrong = await call("POST", "/v1/kategori/1", { token: S.adminToken, body: {} });
    assert.equal(wrong.status, 405);
    assert.equal(wrong.json.message, "Method tidak diizinkan");
    const unknown = await call("GET", "/v1/tidak-ada", { token: S.adminToken });
    assert.equal(unknown.status, 404);
  });

  await t.test("logout mencabut sesi staf", async () => {
    const pair = await login(S.stafEmail, "password123");
    const out = await call("POST", "/v1/auth/logout", {
      token: pair.access_token,
      body: { refresh_token: pair.refresh_token },
    });
    assert.equal(out.status, 200);
    assert.equal(out.json.data, null);

    const me = await call("GET", "/v1/auth/me", { token: pair.access_token });
    assert.equal(me.status, 401);
    assert.equal(me.json.message, "Token telah dicabut (logout)");

    const ref = await call("POST", "/v1/auth/refresh", {
      body: { refresh_token: pair.refresh_token },
    });
    assert.equal(ref.status, 401);
  });
});
