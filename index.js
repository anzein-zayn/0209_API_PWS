const express = require("express");
const connectDatabase = require("./config/db");
const corsMiddleware = require("./middleware/cors");
const { fail } = require("./utils/response");
const errorHandler = require("./middleware/errorHandler");

const app = express();

app.use(corsMiddleware);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Health check server (tanpa token, tanpa menunggu DB) — seperti /v1/health PHP.
app.get("/v1/health", (req, res) => {
  return res.json({ success: true, data: { status: "ok" } });
});

// Dokumentasi dapat diakses tanpa login dan tanpa koneksi database.
app.use(require("./docs/swagger"));

let databaseReady = false;
let databasePromise = null;

app.use(async (req, res, next) => {
  try {
    if (!databaseReady) {
      if (!databasePromise) databasePromise = connectDatabase();
      await databasePromise;
      databaseReady = true;
    }
    next();
  } catch (error) {
    console.error("Database initialization failed:", error.message);
    databasePromise = null;
    return fail(res, "Database gagal diinisialisasi.", 500);
  }
});

app.use("/v1", require("./routes/v1"));

// Path /v1 yang dikenal tetapi method-nya tidak tersedia -> 405 seperti PHP;
// selain itu -> 404.
const KNOWN_V1 =
  /^\/v1\/(health|auth\/(register|login|refresh|logout|me)|kategori|unit-alat|pelanggan|transaksi|pengembalian|dashboard(\/summary)?|laporan\/(transaksi|pengembalian))(\/.*)?$/;

app.use((req, res) => {
  if (req.path.startsWith("/v1/") && KNOWN_V1.test(req.path)) {
    return fail(res, "Method tidak diizinkan", 405);
  }
  return fail(res, "Endpoint tidak ditemukan", 404);
});

app.use(errorHandler);

// Jalankan server hanya bila dieksekusi langsung di lokal.
// Vercel mengimpor app tanpa membuka port tambahan.
if (require.main === module && !process.env.VERCEL) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
    console.log(`Swagger UI: http://localhost:${port}/api-docs`);
  });
}

module.exports = app;
