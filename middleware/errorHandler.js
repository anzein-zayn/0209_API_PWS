const { HttpError } = require("../utils/errors");
const { fail } = require("../utils/response");
const db = require("../models");

// Pemetaan error global. Pesan error internal TIDAK dibocorkan ke client
// (perbaikan dari pola lama yang mengembalikan error.message apa adanya).
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof HttpError) {
    return fail(res, err.message, err.status, err.errors);
  }
  if (err && err.name === "MulterError") {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Ukuran gambar maksimal 5 MB"
        : `Upload gambar gagal: ${err.message}`;
    return fail(res, message, 400);
  }
  if (err instanceof SyntaxError && "body" in err) {
    return fail(res, "Body JSON tidak valid", 400);
  }
  if (err instanceof db.Sequelize.UniqueConstraintError) {
    return fail(res, "Data sudah ada (duplikat)", 409);
  }
  if (err instanceof db.Sequelize.ValidationError) {
    const errors = {};
    for (const e of err.errors || []) errors[e.path] = e.message;
    return fail(res, "Validasi gagal", 422, errors);
  }
  if (err instanceof db.Sequelize.ForeignKeyConstraintError) {
    return fail(res, "Data masih terhubung dengan data lain", 409);
  }

  console.error("Unhandled error:", err);
  return fail(res, "Terjadi kesalahan pada server", 500);
}

module.exports = errorHandler;
