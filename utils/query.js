const { Op } = require("sequelize");
const db = require("../models");

// Pencarian LIKE: PostgreSQL memakai ILIKE (tidak sensitif huruf), dialect lain LIKE.
function like(keyword) {
  const op =
    db.sequelize.getDialect() === "postgres" ? Op.iLike : Op.like;
  return { [op]: `%${keyword}%` };
}

function parseId(req) {
  const id = parseInt(req.params.id, 10);
  return Number.isNaN(id) ? null : id;
}

// Ambil hanya field yang benar-benar dikirim client (untuk PUT parsial PHP).
function pickPresent(body, allowed) {
  const out = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(body, key)) out[key] = body[key];
  }
  return out;
}

module.exports = { like, parseId, pickPresent };
