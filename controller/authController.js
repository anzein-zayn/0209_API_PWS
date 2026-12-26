const bcrypt = require("bcrypt");
const db = require("../models");
const { ok, fail, requiredFields } = require("../utils/response");
const {
  issueTokenPair,
  verifyRefresh,
  hashToken,
} = require("../utils/token");

async function register(req, res, next) {
  try {
    const d = req.body || {};
    if (requiredFields(res, d, ["nama", "email", "password"])) return;
    if (String(d.password).length < 8) {
      return fail(res, "Validasi gagal", 422, { password: "Minimal 8 karakter" });
    }
    if (!String(d.email).includes("@")) {
      return fail(res, "Validasi gagal", 422, { email: "Format email tidak valid" });
    }
    const existing = await db.User.findOne({ where: { email: d.email } });
    if (existing) return fail(res, "Data sudah ada (duplikat)", 409);

    const hash = await bcrypt.hash(String(d.password), 10);
    // PERUBAHAN KEAMANAN dari versi PHP: role dari body diabaikan dan akun baru
    // SELALU dibuat sebagai 'staf'. Akun 'admin' hanya berasal dari seed.
    // (PHP lama memaksa 'admin' untuk semua pendaftar publik.)
    const user = await db.User.create({
      nama: d.nama,
      email: d.email,
      password: hash,
      role: "staf",
      aktif: 1,
    });
    return ok(
      res,
      { id: user.id, nama: user.nama, email: user.email },
      "Registrasi berhasil",
      201
    );
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const d = req.body || {};
    if (requiredFields(res, d, ["email", "password"])) return;

    const user = await db.User.findOne({ where: { email: d.email } });
    if (!user || !(await bcrypt.compare(String(d.password), user.password))) {
      return fail(res, "Email atau password salah", 401);
    }

    // Login mengaktifkan sesi (flag aktif), sama seperti PHP.
    user.aktif = 1;
    await user.save();

    const pair = await issueTokenPair(user);
    return ok(
      res,
      {
        ...pair,
        user: {
          id: user.id,
          nama: user.nama,
          email: user.email,
          role: user.role,
        },
      },
      "Login berhasil"
    );
  } catch (err) {
    return next(err);
  }
}

async function refresh(req, res, next) {
  try {
    const d = req.body || {};
    if (!d.refresh_token) return fail(res, "Refresh token wajib diisi", 400);

    let payload;
    try {
      payload = verifyRefresh(d.refresh_token);
    } catch {
      return fail(res, "Refresh token tidak valid", 401);
    }
    if (!payload || payload.id === undefined) {
      return fail(res, "Refresh token tidak valid", 401);
    }

    const stored = await db.RefreshToken.findOne({
      where: { token_hash: hashToken(d.refresh_token), revoked: 0 },
    });
    if (!stored) return fail(res, "Refresh token telah dicabut (logout)", 401);

    const user = await db.User.findByPk(payload.id);
    if (!user || !user.aktif) return fail(res, "Sesi tidak aktif", 401);

    // Rotasi: refresh token lama dicabut, pasangan token baru diterbitkan.
    const pair = await db.sequelize.transaction(async (t) => {
      stored.revoked = 1;
      await stored.save({ transaction: t });
      return issueTokenPair(user, t);
    });
    return ok(res, pair, "Access token diperbarui");
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    const d = req.body || {};
    if (d.refresh_token) {
      await db.RefreshToken.update(
        { revoked: 1 },
        {
          where: {
            token_hash: hashToken(d.refresh_token),
            id_user: req.user.id,
          },
        }
      );
    } else {
      await db.RefreshToken.update(
        { revoked: 1 },
        { where: { id_user: req.user.id } }
      );
    }
    await db.User.update({ aktif: 0 }, { where: { id: req.user.id } });
    return ok(res, null, "Logout berhasil, token telah dicabut");
  } catch (err) {
    return next(err);
  }
}

async function me(req, res) {
  return ok(res, req.user);
}

module.exports = { register, login, refresh, logout, me };
