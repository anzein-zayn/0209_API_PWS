const db = require("../models");
const { fail } = require("../utils/response");
const { verifyAccess } = require("../utils/token");

// Meniru auth_user() PHP: token diverifikasi, lalu user dimuat dari DB untuk
// memeriksa keberadaan akun dan flag aktif (logout mencabut akses seketika).
async function authMiddleware(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const match = header.match(/^Bearer\s+(\S+)$/i);
    if (!match) return fail(res, "Token tidak ada", 401);

    let payload;
    try {
      payload = verifyAccess(match[1]);
    } catch {
      return fail(res, "Token tidak valid", 401);
    }
    if (!payload || payload.id === undefined) {
      return fail(res, "Token tidak valid", 401);
    }

    const user = await db.User.findByPk(payload.id, {
      attributes: ["id", "nama", "email", "role", "aktif"],
    });
    if (!user) return fail(res, "Pengguna tidak ditemukan", 401);
    if (!user.aktif) return fail(res, "Token telah dicabut (logout)", 401);

    req.user = {
      id: user.id,
      nama: user.nama,
      email: user.email,
      role: user.role,
      aktif: Number(user.aktif),
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

// Authorization berbasis role (PPT slide 14: minimal 1 role).
// Matriks: admin = semua; staf = operasional (tanpa hapus & tanpa master).
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return fail(res, "Tidak memiliki hak akses", 403);
    }
    return next();
  };
}

module.exports = { authMiddleware, requireRole };
