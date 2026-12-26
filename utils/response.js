// Envelope respons meniru helpers.php versi PHP agar kontrak Mobile tidak berubah:
// sukses -> { success: true, data, message? } / { success, data, meta }
// gagal  -> { success: false, message, errors? }

function ok(res, data = null, message = null, status = 200) {
  const body = { success: true, data };
  if (message !== null) body.message = message;
  return res.status(status).json(body);
}

function okMeta(res, data, meta, message = null, status = 200) {
  const body = { success: true, data, meta };
  if (message !== null) body.message = message;
  return res.status(status).json(body);
}

function fail(res, message, status = 400, errors = null) {
  const body = { success: false, message };
  if (errors !== null) body.errors = errors;
  return res.status(status).json(body);
}

function noContent(res) {
  return res.status(204).send();
}

// required_fields() PHP: 422 { message: "Validasi gagal", errors: {...} }.
// Mengembalikan true bila ada error (pemanggil harus return).
function requiredFields(res, data, fields) {
  const errors = {};
  for (const f of fields) {
    if (data[f] === undefined || data[f] === null || data[f] === "") {
      errors[f] = `${f} wajib diisi`;
    }
  }
  if (Object.keys(errors).length > 0) {
    fail(res, "Validasi gagal", 422, errors);
    return true;
  }
  return false;
}

// Pagination halaman() PHP: page >= 1, limit 1..100 (default 20).
function halaman(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  return { page, limit, offset: (page - 1) * limit };
}

// cari() PHP: parameter utama ?q=, alias lama ?search= tetap diterima.
function cari(query) {
  const s = String(query.q ?? query.search ?? "").trim();
  return s === "" ? null : s;
}

function param(query, nama, alias = null) {
  if (query[nama] !== undefined && query[nama] !== "") return query[nama];
  if (alias !== null && query[alias] !== undefined && query[alias] !== "") return query[alias];
  return null;
}

module.exports = { ok, okMeta, fail, noContent, requiredFields, halaman, cari, param };
