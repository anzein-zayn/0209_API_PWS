const multer = require("multer");
const { HttpError } = require("../utils/errors");

// File gambar disimpan di memori lalu diteruskan ke Supabase Storage.
// Penyimpanan lokal tidak persisten di Vercel (PPT slide 10 & 15).
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    if (!ALLOWED.includes(file.mimetype)) {
      cb(new HttpError(400, "Format gambar harus JPG, PNG, atau WebP"));
      return;
    }
    cb(null, true);
  },
});

// Hanya proses bila request memang multipart; request JSON dilewatkan.
function uploadUnitImage(req, res, next) {
  const type = req.headers["content-type"] || "";
  if (!type.includes("multipart/form-data")) return next();
  return upload.single("gambar")(req, res, next);
}

module.exports = { uploadUnitImage };
