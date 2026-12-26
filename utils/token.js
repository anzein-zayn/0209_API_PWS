const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const db = require("../models");

// Secret wajib diisi di production (.env). Fallback di bawah hanya untuk
// development lokal/pengujian dan tidak boleh dipakai di production.
function accessSecret() {
  return process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || "dev-access-secret-ganti-di-produksi";
}
function refreshSecret() {
  return (
    process.env.JWT_REFRESH_SECRET ||
    "dev-refresh-secret-ganti-di-produksi"
  );
}
function accessExpires() {
  return process.env.JWT_ACCESS_EXPIRES || "15m";
}
function refreshExpires() {
  return process.env.JWT_REFRESH_EXPIRES || "7d";
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function signAccess(user) {
  const token = jwt.sign(
    {
      id: user.id,
      nama: user.nama,
      email: user.email,
      role: user.role,
      type: "access",
    },
    accessSecret(),
    { expiresIn: accessExpires() }
  );
  const decoded = jwt.decode(token);
  return { token, expiresAt: decoded.exp, expiresIn: decoded.exp - Math.floor(Date.now() / 1000) };
}

function signRefresh(user) {
  const token = jwt.sign(
    { id: user.id, jti: crypto.randomUUID(), type: "refresh" },
    refreshSecret(),
    { expiresIn: refreshExpires() }
  );
  const decoded = jwt.decode(token);
  return {
    token,
    expiresAt: decoded.exp ? new Date(decoded.exp * 1000) : null,
  };
}

// Terbitkan pasangan token dan simpan hash refresh token di DB.
async function issueTokenPair(user, transaction = null) {
  const access = signAccess(user);
  const refresh = signRefresh(user);
  await db.RefreshToken.create(
    {
      id_user: user.id,
      token_hash: hashToken(refresh.token),
      revoked: 0,
      expires_at: refresh.expiresAt,
    },
    { transaction }
  );
  return {
    access_token: access.token,
    refresh_token: refresh.token,
    token_type: "Bearer",
    berlaku_hingga: new Date(access.expiresAt * 1000).toISOString(),
    expires_in: access.expiresIn,
  };
}

function verifyAccess(token) {
  const payload = jwt.verify(token, accessSecret());
  if (payload.type && payload.type !== "access") throw new Error("bukan access token");
  return payload;
}

function verifyRefresh(token) {
  const payload = jwt.verify(token, refreshSecret());
  if (payload.type === "access") throw new Error("bukan refresh token");
  return payload;
}

module.exports = {
  accessSecret,
  refreshSecret,
  hashToken,
  signAccess,
  signRefresh,
  issueTokenPair,
  verifyAccess,
  verifyRefresh,
};
