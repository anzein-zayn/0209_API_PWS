// Aturan bisnis yang dimigrasikan dari helpers.php/transaksi.php/pengembalian.php PHP.

const TARIF_DENDA = parseFloat(process.env.TARIF_DENDA || "0.20");

function todayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// DATEONLY Sequelize bisa berupa string "YYYY-MM-DD" atau objek Date.
function toDateStr(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

function isDateStr(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function diffDays(a, b) {
  const ta = Date.parse(`${toDateStr(a)}T00:00:00Z`);
  const tb = Date.parse(`${toDateStr(b)}T00:00:00Z`);
  return Math.round((tb - ta) / 86400000);
}

// hari_sewa PHP: (selisih hari) + 1, minimal 1 (hari H sampai H dihitung 1... sebenarnya
// sewa Senin-kembali Senin = 1 hari menurut rumus ini; dipertahankan persis seperti PHP).
function hariSewa(a, b) {
  return Math.max(1, diffDays(a, b) + 1);
}

// hitung_denda PHP: selisih_hari * harga_per_hari * TARIF_DENDA.
// CATATAN: implementasi PHP TIDAK mengalikan jumlah unit (berbeda dengan narasi
// README lama). Rumus PHP dipertahankan agar perilaku tidak berubah; lihat README.
function hitungDenda(aktual, rencana, harga) {
  const selisih = Math.max(0, diffDays(rencana, aktual));
  return [selisih, selisih * Number(harga || 0) * TARIF_DENDA];
}

function kodeTrx(id) {
  return "TRX-" + String(id).padStart(6, "0");
}

function formatRupiah(n) {
  return "Rp " + Number(n || 0).toLocaleString("id-ID");
}

function toInt(v, fallback = 0) {
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? fallback : n;
}

function toFloat(v, fallback = 0) {
  const n = parseFloat(v);
  return Number.isNaN(n) ? fallback : n;
}

// status_efektif PHP: status "disewa" yang melewati jatuh tempo dan belum ada
// pengembalian berubah menjadi "terlambat" (dan perubahan itu disimpan ke DB).
async function statusEfektif(Transaksi, Pengembalian, trx) {
  const status = trx.status;
  if (status !== "disewa") return status;
  if (toDateStr(trx.tanggal_kembali_rencana) >= todayStr()) return status;
  const sudah = await Pengembalian.findOne({
    where: { id_transaksi: trx.id_transaksi },
    attributes: ["id_pengembalian"],
  });
  if (sudah) return status;
  await Transaksi.update(
    { status: "terlambat" },
    { where: { id_transaksi: trx.id_transaksi, status: "disewa" } }
  );
  return "terlambat";
}

module.exports = {
  TARIF_DENDA,
  todayStr,
  toDateStr,
  isDateStr,
  diffDays,
  hariSewa,
  hitungDenda,
  kodeTrx,
  formatRupiah,
  toInt,
  toFloat,
  statusEfektif,
};
